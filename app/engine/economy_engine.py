"""
app/engine/economy_engine.py

Economy Engine — runs first in the simulation cycle.

Computes macro-economic multipliers from the month's MarketCondition
that all other engines consume.

Formulas
--------
demand_multiplier:
    Base 1.0, adjusted by:
    - GDP growth:           +/- 0.015 per percentage point (above/below 2% neutral)
    - Consumer confidence:  +/- 0.003 per point (above/below 100 neutral)
    - Unemployment:         - 0.01 per percentage point above 5% frictional rate
    Clamped to [0.5, 1.8]

cost_multiplier:
    Base 1.0, inflated by:
    - Inflation rate:       + 0.01 per percentage point above 0%
    - Supply disruption:    additional shock in event modifiers
    Clamped to [0.9, 1.5]

wage_pressure:
    Tight labour market (low unemployment) pushes up salary expectations.
    Positive means employees expect raises.
    wage_pressure = max(0, (5.0 - unemployment_rate) * 0.02)

interest_premium:
    When base_interest_rate_pct > 10%, the risk premium businesses
    face on top of the base rate increases.
    interest_premium = max(0, (base_rate - 10) * 0.005)
"""

from __future__ import annotations
from app.engine import EconomyModifiers, EngineError
from app.engine.orchestrator import MarketState


# Tuning constants — adjust these to change macro sensitivity
GDP_NEUTRAL         = 2.0    # % growth considered neutral
GDP_DEMAND_FACTOR   = 0.015  # demand multiplier change per 1% GDP above/below neutral
CC_NEUTRAL          = 100.0  # consumer confidence index neutral level
CC_DEMAND_FACTOR    = 0.003  # demand multiplier change per point of confidence
UNEMP_NEUTRAL       = 5.0    # % unemployment considered frictional (neutral)
UNEMP_DEMAND_FACTOR = 0.010  # demand drag per 1% unemployment above neutral
UNEMP_WAGE_FACTOR   = 0.020  # wage pressure per 1% unemployment below neutral
INFLATION_COST_RATE = 0.010  # cost multiplier increase per 1% inflation
INTEREST_PREMIUM_THRESHOLD = 10.0


class EconomyEngine:
    """
    Converts raw macro indicators into multipliers.
    Pure function — no DB access, no Flask context.
    """

    def compute(self, market: MarketState) -> EconomyModifiers:
        """
        Args:
            market: MarketState dataclass from the orchestrator

        Returns:
            EconomyModifiers with demand, cost, wage, and interest adjustments
        """
        self._validate(market)

        demand_multiplier  = self._compute_demand_multiplier(market)
        cost_multiplier    = self._compute_cost_multiplier(market)
        wage_pressure      = self._compute_wage_pressure(market)
        interest_premium   = self._compute_interest_premium(market)

        # Apply the MarketCondition's own pre-set multipliers on top
        # (these encode seasonal and curated narrative effects)
        demand_multiplier *= market.demand_multiplier
        cost_multiplier   *= market.cost_multiplier

        return EconomyModifiers(
            demand_multiplier=round(demand_multiplier, 4),
            cost_multiplier=round(cost_multiplier, 4),
            wage_pressure=round(wage_pressure, 4),
            interest_premium=round(interest_premium, 4),
        )

    # ── Private methods ───────────────────────────────────────────────────────

    def _validate(self, market: MarketState) -> None:
        if not 0 <= market.inflation_rate_pct <= 100:
            raise EngineError(f"Inflation rate out of range: {market.inflation_rate_pct}")
        if not 0 <= market.unemployment_rate_pct <= 100:
            raise EngineError(f"Unemployment rate out of range: {market.unemployment_rate_pct}")
        if not 0 < market.base_interest_rate_pct <= 100:
            raise EngineError(f"Interest rate out of range: {market.base_interest_rate_pct}")

    def _compute_demand_multiplier(self, market: MarketState) -> float:
        base = 1.0

        # GDP effect
        gdp_delta = market.gdp_growth_pct - GDP_NEUTRAL
        base += gdp_delta * GDP_DEMAND_FACTOR

        # Consumer confidence effect
        cc_delta = market.consumer_confidence_idx - CC_NEUTRAL
        base += cc_delta * CC_DEMAND_FACTOR

        # Unemployment drag
        if market.unemployment_rate_pct > UNEMP_NEUTRAL:
            drag = (market.unemployment_rate_pct - UNEMP_NEUTRAL) * UNEMP_DEMAND_FACTOR
            base -= drag

        return max(0.5, min(1.8, base))

    def _compute_cost_multiplier(self, market: MarketState) -> float:
        base = 1.0 + (market.inflation_rate_pct * INFLATION_COST_RATE)
        return max(0.9, min(1.5, base))

    def _compute_wage_pressure(self, market: MarketState) -> float:
        if market.unemployment_rate_pct < UNEMP_NEUTRAL:
            return (UNEMP_NEUTRAL - market.unemployment_rate_pct) * UNEMP_WAGE_FACTOR
        return 0.0

    def _compute_interest_premium(self, market: MarketState) -> float:
        if market.base_interest_rate_pct > INTEREST_PREMIUM_THRESHOLD:
            return (market.base_interest_rate_pct - INTEREST_PREMIUM_THRESHOLD) * 0.005
        return 0.0