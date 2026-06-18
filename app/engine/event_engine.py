"""
app/engine/event_engine.py

Event Engine — fires random events for a business each month.

Events are drawn from a weighted pool. Each event carries:
  - A probability weight (higher = more likely to fire)
  - Effect modifiers applied to that month's simulation
  - A severity and category for display purposes

Design
------
- At most 2 events fire per month (prevents cascade catastrophes)
- Positive and negative events are drawn from separate pools
  to maintain a rough 40/60 positive/negative ratio
- Event probability is modulated by business state:
    * Low reputation → more negative events
    * High cash → fewer financial crisis events
    * Low morale → more operational events
- The three-act narrative structure weights event types:
    * Early months (1–12):   mostly operational and market events
    * Mid months (13–36):    economic and competitive events intensify
    * Late months (37–60):   regulatory and technological disruptions

All fired events are returned as plain dicts so the orchestrator
can persist them to the Event table without importing ORM models.
"""

from __future__ import annotations
import random
import math
from app.engine import EventModifiers, EngineError
from app.engine.orchestrator import MarketState, BusinessState
from app.engine import EconomyModifiers


# ── Event definitions ─────────────────────────────────────────────────────────
# Each event: (code, title, description, category, severity, is_positive, effects, base_weight)
# effects keys match EventModifiers fields

EVENTS = [

    # ── Positive events ───────────────────────────────────────────────────────

    ("VIRAL_MOMENT",
     "Product goes viral on social media",
     "A customer review goes viral, flooding your business with new interest.",
     "market", "moderate", True,
     {"demand_multiplier": 1.25, "reputation_delta": 5.0},
     0.06),

    ("COMPETITOR_SCANDAL",
     "Rival caught in product quality scandal",
     "A major competitor's product failure drives their customers to seek alternatives.",
     "competitive", "moderate", True,
     {"demand_multiplier": 1.18, "reputation_delta": 3.0},
     0.05),

    ("GOVERNMENT_CONTRACT",
     "Government procurement contract awarded",
     "Your business wins a small government supply contract this month.",
     "regulatory", "moderate", True,
     {"revenue_multiplier": 1.20},
     0.04),

    ("BULK_ORDER",
     "Large bulk order received",
     "A corporate client places an unusually large order this month.",
     "market", "minor", True,
     {"revenue_multiplier": 1.15, "demand_multiplier": 1.10},
     0.09),

    ("STAFF_INNOVATION",
     "Employee introduces cost-saving process",
     "An employee's process improvement reduces production costs this month.",
     "operational", "minor", True,
     {"cost_multiplier": 0.92},
     0.07),

    ("POSITIVE_PRESS",
     "Positive media coverage boosts brand",
     "A local journalist features your business in a glowing reporting.",
     "market", "minor", True,
     {"reputation_delta": 6.0, "demand_multiplier": 1.08},
     0.08),

    ("SUPPLIER_DISCOUNT",
     "Supplier offers seasonal discount",
     "Your primary supplier offers a one-month discount on raw materials.",
     "operational", "minor", True,
     {"cost_multiplier": 0.88},
     0.08),

    ("FESTIVE_SURGE",
     "Festive season demand spike",
     "Holiday spending boosts consumer demand across the market.",
     "market", "moderate", True,
     {"demand_multiplier": 1.22, "revenue_multiplier": 1.15},
     0.06),

    ("TALENT_HIRE",
     "High-skill candidate accepts below-market offer",
     "An experienced industry professional joins at a competitive salary.",
     "operational", "minor", True,
     {"morale_delta": 5.0},
     0.07),

    ("EXPORT_OPPORTUNITY",
     "Export opportunity opens in regional market",
     "Demand from neighbouring markets briefly increases your sales volume.",
     "market", "moderate", True,
     {"demand_multiplier": 1.12, "revenue_multiplier": 1.10},
     0.05),

    # ── Negative events ───────────────────────────────────────────────────────

    ("POWER_OUTAGE",
     "Extended power outage halts production",
     "NEPA cuts disrupt your production line for most of the month.",
     "operational", "moderate", False,
     {"production_capacity_multiplier": 0.72, "cost_multiplier": 1.12},
     0.10),

    ("KEY_STAFF_QUIT",
     "Key department head resigns",
     "A critical manager leaves suddenly, disrupting operations.",
     "operational", "moderate", False,
     {"morale_delta": -10.0, "cost_multiplier": 1.08},
     0.07),

    ("PRODUCT_DEFECT",
     "Product batch recalled due to defect",
     "A quality issue forces you to recall and replace a batch of units.",
     "operational", "major", False,
     {"revenue_multiplier": 0.82, "reputation_delta": -10.0, "cost_multiplier": 1.15},
     0.05),

    ("SUPPLIER_DELAY",
     "Supplier delays shipment by three weeks",
     "Raw material shortage reduces your production capacity this month.",
     "operational", "moderate", False,
     {"production_capacity_multiplier": 0.78},
     0.09),

    ("CUSTOMER_COMPLAINT",
     "High-profile customer complaint goes public",
     "A dissatisfied customer's complaint gains traction online.",
     "market", "moderate", False,
     {"reputation_delta": -7.0, "demand_multiplier": 0.93},
     0.08),

    ("COMPETITOR_PRICE_WAR",
     "Competitor launches aggressive price war",
     "A rival slashes prices by 20%, pulling customers away.",
     "competitive", "major", False,
     {"demand_multiplier": 0.84, "revenue_multiplier": 0.90},
     0.07),

    ("REGULATORY_FINE",
     "Regulatory compliance fine issued",
     "A routine inspection results in a compliance penalty.",
     "regulatory", "moderate", False,
     {"cost_multiplier": 1.18, "reputation_delta": -4.0},
     0.05),

    ("THEFT_OR_LOSS",
     "Inventory theft or shrinkage reportinged",
     "Stock audit reveals significant unaccounted loss this month.",
     "operational", "minor", False,
     {"production_capacity_multiplier": 0.90, "cost_multiplier": 1.06},
     0.07),

    ("FUEL_PRICE_SPIKE",
     "Fuel price spike raises logistics costs",
     "Transport and generator costs surge with the fuel price increase.",
     "economic", "minor", False,
     {"cost_multiplier": 1.10},
     0.10),

    ("MARKET_DOWNTURN",
     "Sector-wide demand slump this month",
     "Consumer spending in your sector drops sharply this month.",
     "economic", "major", False,
     {"demand_multiplier": 0.80, "revenue_multiplier": 0.88},
     0.05),

    ("STRIKE_ACTION",
     "Staff stage a one-day work stoppage",
     "Unresolved salary grievances lead to a short strike.",
     "operational", "moderate", False,
     {"production_capacity_multiplier": 0.80, "morale_delta": -8.0},
     0.04),

    ("CURRENCY_DEPRECIATION",
     "Naira depreciates — import costs rise",
     "Exchange rate moves raise the cost of imported inputs.",
     "economic", "moderate", False,
     {"cost_multiplier": 1.14},
     0.06),
]

# Separate into positive and negative pools for controlled sampling
_POSITIVE_EVENTS = [(code, t, d, cat, sev, pos, eff, w)
                    for code, t, d, cat, sev, pos, eff, w in EVENTS if pos]
_NEGATIVE_EVENTS = [(code, t, d, cat, sev, pos, eff, w)
                    for code, t, d, cat, sev, pos, eff, w in EVENTS if not pos]


class EventEngine:
    """
    Samples and fires random events for a business in a given month.
    Returns both the fired event records and the aggregate EventModifiers.
    """

    # Maximum events per month
    MAX_EVENTS = 2

    # Target ratio: this fraction of fired events are positive
    POSITIVE_RATIO = 0.40

    def generate_events(
        self,
        business: BusinessState,
        market: MarketState,
        economy: EconomyModifiers,
    ) -> tuple[list[dict], EventModifiers]:
        """
        Sample events for this month and aggregate their effects.

        Returns:
            fired_events: list of event dicts for DB persistence
            modifiers:    aggregate EventModifiers for downstream engines
        """
        rng = random.Random()  # non-seeded for true randomness each month

        fired = []
        modifiers = EventModifiers()

        # Decide how many events fire this month (0, 1, or 2)
        num_events = self._sample_event_count(business, market)

        if num_events == 0:
            return fired, modifiers

        # Decide positive/negative split
        num_positive = round(num_events * self.POSITIVE_RATIO)
        num_negative = num_events - num_positive

        # Compute business-state-adjusted weights
        pos_weights = self._adjust_positive_weights(business, market)
        neg_weights = self._adjust_negative_weights(business, market, economy)

        # Sample without replacement
        sampled_positive = self._weighted_sample(
            _POSITIVE_EVENTS, pos_weights, num_positive, rng
        )
        sampled_negative = self._weighted_sample(
            _NEGATIVE_EVENTS, neg_weights, num_negative, rng
        )

        all_sampled = sampled_positive + sampled_negative
        rng.shuffle(all_sampled)  # randomise display order

        for event_tuple in all_sampled:
            code, title, description, category, severity, is_positive, effects, _ = event_tuple

            fired.append({
                "code": code,
                "title": title,
                "description": description,
                "category": category,
                "severity": severity,
                "is_positive": is_positive,
                "effect_json": effects,
            })

            # Accumulate modifiers — multiplicative for multipliers, additive for deltas
            modifiers.revenue_multiplier             *= effects.get("revenue_multiplier", 1.0)
            modifiers.cost_multiplier                *= effects.get("cost_multiplier", 1.0)
            modifiers.demand_multiplier              *= effects.get("demand_multiplier", 1.0)
            modifiers.production_capacity_multiplier *= effects.get("production_capacity_multiplier", 1.0)
            modifiers.reputation_delta               += effects.get("reputation_delta", 0.0)
            modifiers.morale_delta                   += effects.get("morale_delta", 0.0)

        return fired, modifiers

    # ── Private helpers ───────────────────────────────────────────────────────

    def _sample_event_count(
        self, business: BusinessState, market: MarketState
    ) -> int:
        """
        Base probability of events firing:
        - Early months: 60% chance of 1 event, 20% chance of 2
        - Later months: 50% chance of 1 event, 30% chance of 2
        """
        month = market.month_number
        if month <= 12:
            thresholds = (0.20, 0.80)   # P(2), P(1+)
        elif month <= 36:
            thresholds = (0.25, 0.75)
        else:
            thresholds = (0.30, 0.70)

        roll = random.random()
        if roll < thresholds[0]:
            return 2
        elif roll < thresholds[1]:
            return 1
        return 0

    def _adjust_positive_weights(
        self, business: BusinessState, market: MarketState
    ) -> list[float]:
        weights = [e[-1] for e in _POSITIVE_EVENTS]
        # High reputation businesses are more likely to attract positive press
        rep_bonus = (business.reputation_score - 50) / 500  # small adjustment
        return [max(0.001, w + rep_bonus) for w in weights]

    def _adjust_negative_weights(
        self,
        business: BusinessState,
        market: MarketState,
        economy: EconomyModifiers,
    ) -> list[float]:
        weights = [e[-1] for e in _NEGATIVE_EVENTS]
        adjusted = []
        for i, (code, *_, w) in enumerate(_NEGATIVE_EVENTS):
            adj = w
            # Low cash → higher financial event weight
            if business.current_cash < 500_000 and code in (
                "REGULATORY_FINE", "THEFT_OR_LOSS"
            ):
                adj *= 1.4
            # High inflation → higher cost event weight
            if economy.cost_multiplier > 1.1 and code in (
                "FUEL_PRICE_SPIKE", "CURRENCY_DEPRECIATION"
            ):
                adj *= 1.3
            adjusted.append(max(0.001, adj))
        return adjusted

    def _weighted_sample(
        self,
        pool: list,
        weights: list[float],
        n: int,
        rng: random.Random,
    ) -> list:
        """Sample n items from pool without replacement using weights."""
        if n <= 0 or not pool:
            return []
        n = min(n, len(pool))
        indices = list(range(len(pool)))
        chosen = []
        remaining_weights = list(weights)

        for _ in range(n):
            total = sum(remaining_weights)
            if total <= 0:
                break
            roll = rng.random() * total
            cumulative = 0.0
            for idx in indices:
                if idx in [c[0] for c in chosen]:
                    continue
                cumulative += remaining_weights[idx]
                if roll <= cumulative:
                    chosen.append((idx, pool[idx]))
                    remaining_weights[idx] = 0.0
                    break

        return [item for _, item in chosen]