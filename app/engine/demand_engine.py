"""
app/engine/demand_engine.py

Demand Engine — fourth in the simulation sequence.

Computes the total units demanded from the player's business this month.

The core demand model uses a price elasticity formula augmented
by non-price factors: reputation, marketing awareness, product quality,
employee productivity, and macro conditions.

Core formula
------------
base_demand = business_type.base_demand_units

price_factor:
    Computed using constant elasticity of demand:
        price_factor = (reference_price / actual_price) ^ elasticity
    reference_price = business_type's implied reference (base_demand / 2 units threshold)
    If price > reference_price → demand falls
    If price < reference_price → demand rises

reputation_factor:
    reputation_factor = 0.7 + (reputation_score / 100) * 0.6
    (0.7 at zero reputation, 1.3 at perfect reputation)

marketing_factor:
    marketing_factor = 1.0 + marketing_effectiveness * spend_ratio
    spend_ratio = marketing_spend / marketing_saturation_point
    Uses log scaling for diminishing returns:
        spend_effect = log(1 + spend_ratio) * marketing_sensitivity

quality_factor:
    quality_factor = 0.8 + (quality_level / 10) * 0.4
    (0.8 at quality 1, 1.2 at quality 10)

productivity_factor:
    productivity_multiplier from EmployeeResult — better staff = better service = more sales

final_demand = int(
    base_demand
    × price_factor
    × reputation_factor
    × marketing_factor
    × quality_factor
    × productivity_factor
    × economy_demand_multiplier
    × event_demand_multiplier
    × seasonal_multiplier
)
Clamped to [0, base_demand * 3]  — never more than 3× baseline in one month
"""

from __future__ import annotations
import math
from app.engine import DemandResult, EconomyModifiers, EventModifiers, EmployeeResult, EngineError
from app.engine.orchestrator import BusinessState, DecisionState, MarketState


# Tuning constants
MARKETING_SATURATION    = 500_000   # ₦ spend beyond which returns heavily diminish
MARKETING_SENSITIVITY   = 0.35      # max demand boost from marketing alone
REFERENCE_PRICE_FACTOR  = 1.0       # reference price = business average unit price
MAX_DEMAND_MULTIPLIER   = 3.0       # demand can never exceed 3× base in one month
MIN_DEMAND_MULTIPLIER   = 0.05      # demand never fully collapses


class DemandEngine:
    """
    Computes total units demanded for the month.
    Runs fourth — after employees, before inventory.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        market: MarketState,
        economy: EconomyModifiers,
        event_mods: EventModifiers,
        emp_result: EmployeeResult,
    ) -> DemandResult:
        """
        Args:
            business:   business state snapshot
            decision:   player decisions (price, marketing, quality investment)
            market:     global market conditions
            economy:    economy engine output
            event_mods: event engine output
            emp_result: employee engine output

        Returns:
            DemandResult with demand_units and component factors
        """
        self._validate(decision)

        base = business.base_demand_units

        # ── Component factors ─────────────────────────────────────────────────
        price_factor       = self._price_factor(business, decision)
        reputation_factor  = self._reputation_factor(business)
        marketing_factor   = self._marketing_factor(decision, market)
        quality_factor     = self._quality_factor(business, decision)
        productivity_factor = emp_result.productivity_multiplier
        seasonal_factor    = self._seasonal_factor(business, market)

        # ── Aggregate ─────────────────────────────────────────────────────────
        raw_multiplier = (
            price_factor
            * reputation_factor
            * marketing_factor
            * quality_factor
            * productivity_factor
            * economy.demand_multiplier
            * event_mods.demand_multiplier
            * seasonal_factor
        )

        # Clamp to prevent absurd values
        raw_multiplier = max(MIN_DEMAND_MULTIPLIER, min(MAX_DEMAND_MULTIPLIER, raw_multiplier))
        demand_units = int(base * raw_multiplier)

        return DemandResult(
            demand_units=demand_units,
            price_elasticity_factor=round(price_factor, 4),
            marketing_boost=round(marketing_factor - 1.0, 4),
            quality_boost=round(quality_factor - 1.0, 4),
            reputation_boost=round(reputation_factor - 1.0, 4),
            seasonal_multiplier=round(seasonal_factor, 4),
        )

    # ── Private methods ───────────────────────────────────────────────────────

    def _validate(self, decision: DecisionState) -> None:
        if decision.product_price <= 0:
            raise EngineError(
                f"product_price must be positive, got {decision.product_price}"
            )

    def _price_factor(
        self, business: BusinessState, decision: DecisionState
    ) -> float:
        """
        Constant elasticity of demand.
        Reference price = unit_cost × (1 + target_margin).
        At reference price, demand_factor = 1.0.
        """
        # Reference price: 40% above cost — a healthy, neutral margin
        reference_price = business.unit_cost * 1.40
        if reference_price <= 0:
            return 1.0

        ratio = reference_price / decision.product_price
        factor = ratio ** business.price_elasticity

        # Clamp: extreme pricing shouldn't produce impossible demand
        return max(0.1, min(4.0, factor))

    def _reputation_factor(self, business: BusinessState) -> float:
        """Reputation 0–100 maps to factor 0.7–1.3."""
        return 0.7 + (business.reputation_score / 100.0) * 0.6

    def _marketing_factor(
        self, decision: DecisionState, market: MarketState
    ) -> float:
        """
        Log-scaled marketing effect with diminishing returns.
        At MARKETING_SATURATION spend, boost ≈ MARKETING_SENSITIVITY.
        """
        spend = max(0.0, decision.marketing_spend)
        if spend == 0:
            return 1.0

        spend_ratio = spend / MARKETING_SATURATION
        log_effect  = math.log(1 + spend_ratio) * MARKETING_SENSITIVITY

        # Consumer confidence modulates marketing effectiveness
        cc_modifier = market.consumer_confidence_idx / 100.0
        return 1.0 + log_effect * cc_modifier

    def _quality_factor(
        self, business: BusinessState, decision: DecisionState
    ) -> float:
        """
        Base quality 1–10 maps to factor 0.8–1.2.
        Quality investment this month provides a temporary boost.
        """
        base_factor = 0.8 + (business.quality_level / 10.0) * 0.4

        # Quality investment this month gives immediate but partial boost
        invest_boost = 0.0
        if decision.quality_investment > 0:
            invest_boost = min(
                0.05,
                math.log(1 + decision.quality_investment / 200_000) * 0.05
            )

        return base_factor + invest_boost

    def _seasonal_factor(
        self, business: BusinessState, market: MarketState
    ) -> float:
        """
        Seasonality — Q4 (months 10–12, 22–24, etc.) boosts consumer demand.
        Q1 (months 1–3) is typically slow. This is modulated by the
        business type's seasonality_factor.
        """
        month_in_year = ((market.month_number - 1) % 12) + 1

        if month_in_year in (11, 12):       # Nov–Dec festive surge
            base_seasonal = 1.20
        elif month_in_year in (10,):         # Oct — pre-festive build
            base_seasonal = 1.10
        elif month_in_year in (1, 2):        # Jan–Feb post-festive slump
            base_seasonal = 0.88
        elif month_in_year in (8, 9):        # Back-to-school period
            base_seasonal = 1.05
        else:
            base_seasonal = 1.0

        # business_type.seasonality_factor amplifies or dampens the effect
        # A factor of 1.0 = normal seasonality, 0.5 = half the seasonal swing
        neutral = 1.0
        seasonal_swing = base_seasonal - neutral
        return neutral + (seasonal_swing * business.seasonality_factor)