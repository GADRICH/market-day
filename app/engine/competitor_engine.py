"""
app/engine/competitor_engine.py

Competitor Engine — ninth and final in the simulation sequence.

Two responsibilities:
  1. AI decision making — each competitor responds to market conditions
     and the player's moves with personality-driven decisions
  2. Market share allocation — split total market demand across all
     participants based on their competitive position scores

Competitor personalities
------------------------
AGGRESSIVE:
    Monitors player price. If player price is more than 5% higher,
    undercuts by 3–8%. Maxes out marketing spend each month.
    Will sacrifice margin to win market share.

INNOVATIVE:
    Focuses on quality investment. Does not chase price.
    Grows quality by 1 tier per 6 months. Commands premium.
    Reputation compounds over time — hardest to beat long-term.

CONSERVATIVE:
    Adjusts price by at most 2% per month. Low marketing spend.
    Reacts slowly. Predictable but resilient — hard to bankrupt.

OPPORTUNISTIC:
    Monitors player's weaknesses. If player has low stock or low
    reputation, increases marketing. If player raises price sharply,
    immediately undercuts.

NICHE:
    Targets a specific segment — ignores market share < 15%.
    Defends its niche fiercely if share drops below that floor.
    Does not respond to players outside its niche.

Market share allocation
-----------------------
Each participant (player + all competitors) receives a competitive
position score based on:
    score = (price_factor × 0.30)
           + (reputation × 0.25)
           + (quality_tier × 0.20)
           + (marketing_intensity × 0.15)
           + (availability_factor × 0.10)

Market share is proportional to score (softmax-style distribution).
"""

from __future__ import annotations
import random
import math
from app.engine import CompetitorResult, EngineError
from app.engine.orchestrator import BusinessState, DecisionState, EngineResult, MarketState


# Weight for each competitive dimension in market share calculation
SHARE_WEIGHTS = {
    "price":        0.30,
    "reputation":   0.25,
    "quality":      0.20,
    "marketing":    0.15,
    "availability": 0.10,
}

# Personality-specific aggression bounds
PERSONALITY_CONFIGS = {
    "aggressive":    {"price_sensitivity": 0.05, "max_undercut": 0.08, "marketing_weight": 0.9},
    "innovative":    {"price_sensitivity": 0.12, "max_undercut": 0.02, "marketing_weight": 0.5},
    "conservative":  {"price_sensitivity": 0.20, "max_price_move": 0.02, "marketing_weight": 0.3},
    "opportunistic": {"price_sensitivity": 0.06, "max_undercut": 0.10, "marketing_weight": 0.7},
    "niche":         {"price_sensitivity": 0.15, "niche_threshold": 0.15, "marketing_weight": 0.4},
}


class CompetitorEngine:
    """
    Runs competitor AI decisions and allocates market share.
    Runs ninth — last in the sequence.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        result: EngineResult,
        competitors: list[dict],
        market: MarketState,
    ) -> CompetitorResult:
        """
        Args:
            business:     player's business snapshot
            decision:     player's decisions (price, marketing)
            result:       aggregated result so far
            competitors:  list of competitor state dicts (from orchestrator)
            market:       market conditions

        Returns:
            CompetitorResult with player_market_share_pct and competitor actions
        """
        if not competitors:
            return CompetitorResult(
                player_market_share_pct=100.0,
                total_market_units=result.demand_units,
                competitor_actions=[],
            )

        # ── Step 1: Competitor AI decisions ───────────────────────────────────
        competitor_actions = []
        updated_competitors = []

        for comp in competitors:
            action = self._make_competitor_decision(
                comp, decision, business, market, result
            )
            competitor_actions.append(action)
            updated_competitors.append({**comp, **action.get("state_updates", {})})

        # ── Step 2: Build participant list ────────────────────────────────────
        # Player entry
        player_score = self._competitive_score(
            price=decision.product_price,
            reputation=business.reputation_score,
            quality=business.quality_level,
            marketing_spend=decision.marketing_spend,
            has_stock=not result.stockout_occurred,
            market=market,
        )

        comp_scores = []
        for comp in updated_competitors:
            score = self._competitive_score(
                price=comp.get("price", comp.get("current_price", 2000)),
                reputation=comp.get("reputation", comp.get("current_reputation", 50)),
                quality=comp.get("quality_tier", 5),
                marketing_spend=self._estimate_comp_marketing(comp, market),
                has_stock=True,     # competitors assumed to have adequate stock
                market=market,
            )
            comp_scores.append(score)

        # ── Step 3: Market share allocation (softmax) ─────────────────────────
        all_scores = [player_score] + comp_scores
        # Softmax with temperature to control spread
        temperature = 2.0
        exps = [math.exp(s / temperature) for s in all_scores]
        total_exp = sum(exps)
        shares = [e / total_exp * 100.0 for e in exps]

        player_share = shares[0]

        # Attach share to each competitor action record
        for i, action in enumerate(competitor_actions):
            action["new_market_share_pct"] = round(shares[i + 1], 2)

        return CompetitorResult(
            player_market_share_pct=round(player_share, 2),
            total_market_units=result.demand_units,
            competitor_actions=competitor_actions,
        )

    # ── AI decision making ────────────────────────────────────────────────────

    def _make_competitor_decision(
        self,
        comp: dict,
        player_decision: DecisionState,
        business: BusinessState,
        market: MarketState,
        result: EngineResult,
    ) -> dict:
        """
        Determine what a competitor does this month based on personality.
        Returns an action dict with new price and state updates.
        """
        personality = comp.get("personality", "conservative")
        aggression  = comp.get("aggression_level", 3)
        current_price = float(comp.get("price", comp.get("current_price", 2000)))
        config = PERSONALITY_CONFIGS.get(personality, PERSONALITY_CONFIGS["conservative"])

        new_price = current_price
        action_description = "No significant change"

        # ── AGGRESSIVE: undercut if player price is high enough ───────────────
        if personality == "aggressive":
            price_gap = player_decision.product_price - current_price
            threshold = player_decision.product_price * config["price_sensitivity"]
            if price_gap > threshold:
                undercut_pct = random.uniform(0.03, config["max_undercut"])
                new_price = player_decision.product_price * (1 - undercut_pct)
                action_description = f"Undercut player by {undercut_pct*100:.1f}%"

        # ── INNOVATIVE: raise price as quality increases ───────────────────────
        elif personality == "innovative":
            # Slowly raise price to reflect quality premium
            if market.month_number % 3 == 0:  # adjust every 3 months
                new_price = current_price * 1.03
                action_description = "Incremental quality-based price increase"

        # ── CONSERVATIVE: small, slow adjustments ─────────────────────────────
        elif personality == "conservative":
            # Mirror market inflation gently
            if market.inflation_rate_pct > 5.0:
                new_price = current_price * (1 + config["max_price_move"])
                action_description = "Inflation-driven minor price increase"

        # ── OPPORTUNISTIC: exploit player weaknesses ──────────────────────────
        elif personality == "opportunistic":
            if result.stockout_occurred:
                # Player has stock issues — increase marketing to grab customers
                new_price = current_price * 0.97
                action_description = "Exploiting player stockout — reduced price"
            elif player_decision.product_price > current_price * 1.10:
                undercut_pct = random.uniform(0.05, config["max_undercut"])
                new_price = player_decision.product_price * (1 - undercut_pct)
                action_description = f"Opportunistic undercut {undercut_pct*100:.1f}%"

        # ── NICHE: defend territory, ignore everything else ───────────────────
        elif personality == "niche":
            comp_share = comp.get("market_share_pct", 0)
            if comp_share < config["niche_threshold"] * 100:
                # Below niche floor — fight back with small price drop
                new_price = current_price * 0.95
                action_description = "Defending niche market position"

        # Apply aggression multiplier — higher aggression = more extreme moves
        aggression_factor = 1.0 + (aggression - 3) * 0.02
        if new_price != current_price:
            price_delta = new_price - current_price
            new_price = current_price + (price_delta * aggression_factor)

        # Never let competitor price go below cost (rough floor at 60% of player cost)
        min_price = business.unit_cost * 0.6
        new_price = max(min_price, round(new_price, 2))

        return {
            "competitor_id": comp.get("id"),
            "name": comp.get("name"),
            "old_price": round(current_price, 2),
            "new_price": round(new_price, 2),
            "action": action_description,
            "personality": personality,
            "state_updates": {
                "price": round(new_price, 2),
            },
        }

    # ── Scoring ───────────────────────────────────────────────────────────────

    def _competitive_score(
        self,
        price: float,
        reputation: float,
        quality: int,
        marketing_spend: float,
        has_stock: bool,
        market: MarketState,
    ) -> float:
        """
        Compute a single composite competitive position score.
        Higher = more attractive to customers.
        """
        # Price score: lower price = higher score (inverted, normalized)
        # Assumes a ₦5000 reference maximum price
        price_score = max(0.0, (5000 - price) / 5000 * 100)

        # Reputation score: direct 0–100
        rep_score = float(reputation)

        # Quality score: 1–10 → 0–100
        quality_score = (quality / 10.0) * 100

        # Marketing intensity: log-scaled 0–100
        marketing_score = min(100.0, math.log(1 + marketing_spend / 200_000) * 30.0)

        # Availability: stockout = heavy penalty
        availability_score = 100.0 if has_stock else 20.0

        return (
            price_score        * SHARE_WEIGHTS["price"]
            + rep_score        * SHARE_WEIGHTS["reputation"]
            + quality_score    * SHARE_WEIGHTS["quality"]
            + marketing_score  * SHARE_WEIGHTS["marketing"]
            + availability_score * SHARE_WEIGHTS["availability"]
        )

    def _estimate_comp_marketing(self, comp: dict, market: MarketState) -> float:
        """
        Estimate competitor marketing spend from their personality.
        Aggressive = high spend, Conservative = low spend.
        """
        personality = comp.get("personality", "conservative")
        config = PERSONALITY_CONFIGS.get(personality, PERSONALITY_CONFIGS["conservative"])
        base_spend = 200_000
        return base_spend * config.get("marketing_weight", 0.4)