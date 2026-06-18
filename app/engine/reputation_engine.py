"""
app/engine/reputation_engine.py

Reputation Engine — eighth in the simulation sequence.

Reputation is a 0–100 score that accumulates and decays based on:
  1. Quality of product (quality_level and quality_investment)
  2. Customer service (employee morale and stockout behaviour)
  3. Events (PR crises, viral moments, product recalls)
  4. Marketing channel reputation bonuses
  5. Natural decay — reputation erodes without active maintenance

Formula
-------
new_score = clamp(
    old_score
    + quality_contribution
    + service_contribution
    + event_contribution
    + marketing_reputation_bonus
    - decay
    , 0, 100
)

quality_contribution:
    Driven by quality_level relative to 5 (neutral):
        base_quality_delta = (quality_level - 5) * 0.8   # -3.2 to +4.0
    Quality investment this month gives a bonus:
        invest_delta = log(1 + invest / 300000) * 2.0    # 0 to ~2.5

service_contribution:
    Stockout penalty:
        stockout_penalty = stockout_units / base_demand * 10   # up to -5 pts
    Morale bonus (good staff = better service):
        morale_bonus = (avg_morale - 50) / 100 * 3.0   # -1.5 to +1.5

event_contribution:
    Sum of all event reputation_delta values from fired events.

decay:
    Base decay rate of 1.5 pts per month — reputation erodes naturally.
    Offset by quality and service — a well-run business holds its score.

customer_satisfaction:
    Separate from reputation. Reflects this month's experience:
        satisfaction = 50
                     + (profit_margin_pct * 0.5)    # healthy margins → better service
                     + (quality_level - 5) * 3.0
                     - stockout_penalty * 5.0
                     + (avg_morale - 50) * 0.2
    Clamped to [0, 100]
"""

from __future__ import annotations
import math
from app.engine import ReputationResult, EngineError
from app.engine.orchestrator import BusinessState, DecisionState, EngineResult


DECAY_RATE          = 1.5    # pts lost per month without intervention
MAX_QUALITY_DELTA   = 4.0
MAX_SERVICE_DELTA   = 3.0
STOCKOUT_REP_FACTOR = 10.0   # reputation points per full month of unmet demand


class ReputationEngine:
    """
    Computes end-of-month reputation score and customer satisfaction.
    Runs eighth — after marketing, before competitors.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        result: EngineResult,
        fired_events: list[dict],
        marketing_reputation_bonus: float = 0.0,
    ) -> ReputationResult:
        """
        Args:
            business:                    business snapshot
            decision:                    player decisions
            result:                      aggregated EngineResult (has units sold, profit margin, etc.)
            fired_events:                list of event dicts from EventEngine
            marketing_reputation_bonus:  from MarketingEngine.channel_bonus

        Returns:
            ReputationResult
        """
        old_score = float(business.reputation_score)

        # ── Quality contribution ──────────────────────────────────────────────
        quality_contribution = self._quality_contribution(
            business, decision
        )

        # ── Service contribution ──────────────────────────────────────────────
        service_contribution = self._service_contribution(
            result, business
        )

        # ── Event contribution ────────────────────────────────────────────────
        event_contribution = sum(
            e.get("effect_json", {}).get("reputation_delta", 0.0)
            for e in fired_events
        )

        # ── Natural decay ─────────────────────────────────────────────────────
        # Decay is reduced if the business is actively investing in quality/service
        active_investment = float(decision.quality_investment) + float(decision.training_spend)
        decay_reduction = min(DECAY_RATE, math.log(1 + active_investment / 200_000) * DECAY_RATE)
        decay = max(0.0, DECAY_RATE - decay_reduction)

        # ── Compute new score ─────────────────────────────────────────────────
        new_score = (
            old_score
            + quality_contribution
            + service_contribution
            + event_contribution
            + marketing_reputation_bonus
            - decay
        )
        new_score = max(0.0, min(100.0, new_score))

        # ── Customer satisfaction ─────────────────────────────────────────────
        customer_satisfaction = self._customer_satisfaction(
            business, result, fired_events
        )

        return ReputationResult(
            score=round(new_score, 2),
            delta=round(new_score - old_score, 2),
            quality_contribution=round(quality_contribution, 2),
            service_contribution=round(service_contribution, 2),
            event_contribution=round(event_contribution, 2),
            decay_amount=round(decay, 2),
            customer_satisfaction=round(customer_satisfaction, 2),
        )

    # ── Private methods ───────────────────────────────────────────────────────

    def _quality_contribution(
        self, business: BusinessState, decision: DecisionState
    ) -> float:
        """
        Quality level relative to neutral (5) drives reputation.
        Additional investment this month gives a one-off boost.
        """
        base_delta = (business.quality_level - 5) * 0.8
        invest_delta = 0.0
        if decision.quality_investment > 0:
            invest_delta = min(
                2.5,
                math.log(1 + float(decision.quality_investment) / 300_000) * 2.5
            )
        return max(-3.5, min(MAX_QUALITY_DELTA, base_delta + invest_delta))

    def _service_contribution(
        self, result: EngineResult, business: BusinessState
    ) -> float:
        """
        Customer service reputation effect.
        Stockouts are the biggest negative — unfulfilled demand is remembered.
        Employee morale affects service quality.
        """
        service_delta = 0.0

        # Stockout penalty — proportional to unmet demand fraction
        if result.stockout_occurred and result.demand_units > 0:
            unmet_fraction = result.stockout_units / result.demand_units
            stockout_penalty = unmet_fraction * STOCKOUT_REP_FACTOR
            service_delta -= min(5.0, stockout_penalty)

        # Morale bonus — well-paid, trained staff provide better service
        morale = result.average_morale if hasattr(result, 'average_morale') else 70.0
        morale_bonus = (morale - 50.0) / 100.0 * MAX_SERVICE_DELTA
        service_delta += morale_bonus

        return max(-5.0, min(MAX_SERVICE_DELTA, service_delta))

    def _customer_satisfaction(
        self,
        business: BusinessState,
        result: EngineResult,
        fired_events: list[dict],
    ) -> float:
        """
        Customer satisfaction is a per-month experience score (0–100).
        Distinct from reputation which is a long-term accumulated score.
        """
        satisfaction = 50.0

        # Profit margin proxy for value perception
        if result.revenue > 0:
            margin_pct = result.net_profit / result.revenue * 100
            satisfaction += min(10.0, margin_pct * 0.3)

        # Quality level
        satisfaction += (business.quality_level - 5) * 3.0

        # Stockout dissatisfaction
        if result.stockout_occurred and result.demand_units > 0:
            unmet = result.stockout_units / result.demand_units
            satisfaction -= unmet * 20.0

        # Employee morale → service quality
        morale = result.average_morale if hasattr(result, 'average_morale') else 70.0
        satisfaction += (morale - 50.0) * 0.2

        # Event impacts
        for event in fired_events:
            rep_delta = event.get("effect_json", {}).get("reputation_delta", 0.0)
            satisfaction += rep_delta * 0.5

        return max(0.0, min(100.0, satisfaction))