"""
app/engine/marketing_engine.py

Marketing Engine — seventh in the simulation sequence.

Models how marketing spend converts to brand awareness and demand uplift.
The marketing_factor it computes was already applied in the demand engine —
this engine provides a richer breakdown and channel-specific bonuses
used by the reputation engine and analytics.

Marketing channels and their modifiers
---------------------------------------
SOCIAL_MEDIA:
    High reach, low cost, best for reputation and youth market.
    Effectiveness peaks below ₦200k spend — diminishing returns fast.
    Bonus: +2 reputation pts per ₦100k, demand multiplier ×1.05

TRADITIONAL (TV/Radio/Print):
    High cost, mass market reach.
    Better for consumer confidence markets (when CC index > 100).
    Bonus: demand multiplier ×1.08 above ₦300k spend

DIRECT_SALES:
    Personal selling, B2B focus.
    Lower demand multiplier but higher conversion rate.
    Bonus: +15% units-sold conversion efficiency

OUTDOOR (Billboards/Banners):
    Brand building — slow reputation accumulation.
    Low immediate demand boost but sustained reputation effect.
    Bonus: +3 reputation pts flat

PROMOTIONS (Discounts/Bundles):
    Immediate demand spike but reputation-neutral or slight negative.
    Best for clearing excess stock.
    Bonus: demand multiplier ×1.12, reputation −1

None / Minimal:
    No channel specified — generic low-efficiency spend.
    No bonus applied.
"""

from __future__ import annotations
import math
from app.engine import MarketingResult, EngineError
from app.engine.orchestrator import BusinessState, DecisionState, MarketState
from app.engine import DemandResult


CHANNEL_CONFIGS = {
    "social_media": {
        "saturation": 200_000,
        "demand_bonus_multiplier": 1.05,
        "reputation_bonus": 2.0,
        "sensitivity": 0.30,
    },
    "traditional": {
        "saturation": 500_000,
        "demand_bonus_multiplier": 1.08,
        "reputation_bonus": 1.0,
        "sensitivity": 0.25,
    },
    "direct_sales": {
        "saturation": 300_000,
        "demand_bonus_multiplier": 1.04,
        "reputation_bonus": 0.5,
        "sensitivity": 0.20,
    },
    "outdoor": {
        "saturation": 250_000,
        "demand_bonus_multiplier": 1.03,
        "reputation_bonus": 3.0,
        "sensitivity": 0.15,
    },
    "promotions": {
        "saturation": 150_000,
        "demand_bonus_multiplier": 1.12,
        "reputation_bonus": -1.0,
        "sensitivity": 0.40,
    },
}
DEFAULT_CHANNEL = {
    "saturation": 400_000,
    "demand_bonus_multiplier": 1.0,
    "reputation_bonus": 0.0,
    "sensitivity": 0.20,
}


class MarketingEngine:
    """
    Computes marketing effectiveness and channel bonuses.
    Runs seventh — after finance, before reputation.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        demand_result: DemandResult,
        market: MarketState,
    ) -> MarketingResult:
        """
        Args:
            business:       business state
            decision:       player decisions (marketing_spend, marketing_channel)
            demand_result:  demand engine output (for context)
            market:         global conditions (consumer confidence modulates effectiveness)

        Returns:
            MarketingResult
        """
        spend = max(0.0, float(decision.marketing_spend))
        channel = (decision.marketing_channel or "").lower().replace(" ", "_")
        config = CHANNEL_CONFIGS.get(channel, DEFAULT_CHANNEL)

        if spend == 0:
            return MarketingResult(
                awareness_gained=0.0,
                effectiveness_multiplier=1.0,
                channel_bonus=0.0,
            )

        # ── Awareness gained ──────────────────────────────────────────────────
        # Log-scaled awareness: more spend = more awareness, diminishing returns
        spend_ratio = spend / config["saturation"]
        raw_awareness = math.log(1 + spend_ratio) * 30.0  # max ~30 pts awareness
        # Consumer confidence amplifies marketing reach
        cc_boost = market.consumer_confidence_idx / 100.0
        awareness_gained = min(25.0, raw_awareness * cc_boost)

        # ── Effectiveness multiplier ──────────────────────────────────────────
        # This was already factored into demand_engine's marketing_factor.
        # Here we quantify it for reporting and channel bonuses.
        effectiveness = 1.0 + math.log(1 + spend_ratio) * config["sensitivity"]

        # Traditional media performs better when consumer confidence is high
        if channel == "traditional" and market.consumer_confidence_idx > 110:
            effectiveness *= 1.05

        effectiveness_multiplier = round(min(1.5, effectiveness), 4)

        # ── Channel bonus (reputation delta fed to reputation engine) ─────────
        channel_bonus = config["reputation_bonus"]

        return MarketingResult(
            awareness_gained=round(awareness_gained, 2),
            effectiveness_multiplier=effectiveness_multiplier,
            channel_bonus=round(channel_bonus, 2),
        )