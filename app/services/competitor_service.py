"""
app/services/competitor_service.py

Competitor Service.

Manages the full competitor AI lifecycle beyond single-month decisions:
  1. Competitor initialisation when a business is created
  2. Multi-month strategy arc management
  3. Player behaviour memory (competitor "remembers" what you did)
  4. Intel snapshots written after each simulation cycle
  5. Competitor announcements for the news feed
  6. Personality evolution under sustained market pressure

Architecture
------------
The competitor_engine (Phase 7) handles month-by-month price and
market share computation. This service handles everything that
requires DB state across multiple months.

The orchestrator calls:
    competitor_service.prepare_competitors(business_id, month_number)
        → returns list[dict] for the engine

After the cycle:
    competitor_service.record_results(business_id, month_number, engine_result)
        → writes CompetitorSnapshot rows
        → updates Competitor.current_* fields
        → generates news feed announcements
"""

from __future__ import annotations
import random
from sqlalchemy import select
from app.extensions import db
from app.models.competitor import (
    Competitor, CompetitorStrategy, CompetitorSnapshot,
    CompetitorPersonality,
)
from app.models.simulation import SimulationMonth, MonthlyDecision
from app.engine import CompetitorResult


# ── Competitor name pool ──────────────────────────────────────────────────────
# Nigerian-flavoured business names by personality archetype

COMPETITOR_NAMES = {
    CompetitorPersonality.AGGRESSIVE: [
        "SwiftForce Ltd", "RapidEdge Enterprises", "PriceSlash Nigeria",
        "BoldMart Holdings", "StrikeFast Trading", "QuickWin Distributors",
    ],
    CompetitorPersonality.INNOVATIVE: [
        "NovaTech Solutions", "FutureBrand Nigeria", "Apex Innovations",
        "BrightPath Ventures", "TechForward Ltd", "PrecisionPlus Nigeria",
    ],
    CompetitorPersonality.CONSERVATIVE: [
        "Heritage Traders Ltd", "StableGround Nigeria", "Steadfast Commerce",
        "TrustMark Enterprises", "AnchorBay Trading", "GoldSeal Nigeria",
    ],
    CompetitorPersonality.OPPORTUNISTIC: [
        "FlexMart Nigeria", "AgileFirst Ventures", "PivotEdge Ltd",
        "SmartGrab Trading", "OpenDoor Commerce", "QuickShift Enterprises",
    ],
    CompetitorPersonality.NICHE: [
        "PureChoice Nigeria", "SelectBrand Ltd", "EliteServe Trading",
        "PremiumNiche Ventures", "TargetFirst Nigeria", "RefinedMart Ltd",
    ],
}

COMPETITOR_TAGLINES = {
    CompetitorPersonality.AGGRESSIVE:   "We'll beat any price — guaranteed.",
    CompetitorPersonality.INNOVATIVE:   "Tomorrow's products, today.",
    CompetitorPersonality.CONSERVATIVE: "Trusted quality, consistent value.",
    CompetitorPersonality.OPPORTUNISTIC:"Always in the right place at the right time.",
    CompetitorPersonality.NICHE:        "The best for those who know best.",
}


class CompetitorService:

    # ── Initialisation ────────────────────────────────────────────────────────

    def initialise_competitors(
        self,
        business_id: int,
        business_type_id: int,
        starting_price: float,
        num_competitors: int = 3,
    ) -> list[Competitor]:
        """
        Assign AI competitors to a newly founded business.
        Called once by business_service.found_business().

        Assigns a mix of personalities so the player faces varied threats:
          - Always includes one AGGRESSIVE competitor
          - Always includes one CONSERVATIVE competitor
          - Remaining slots filled randomly from other personalities
        """
        personalities = self._select_personality_mix(num_competitors)
        competitors = []

        for personality in personalities:
            name = random.choice(COMPETITOR_NAMES[personality])

            # Starting price — competitors start near player's price
            # with personality-driven offsets
            price_offset = self._starting_price_offset(personality)
            competitor_price = max(
                starting_price * 0.5,
                starting_price * price_offset
            )

            competitor = Competitor(
                business_id=business_id,
                name=name,
                tagline=COMPETITOR_TAGLINES[personality],
                personality=personality,
                aggression_level=self._starting_aggression(personality),
                current_price=round(competitor_price, 2),
                current_market_share_pct=0.0,   # set after first cycle
                current_reputation=round(random.uniform(45.0, 65.0), 1),
                current_cash=round(random.uniform(1_500_000, 5_000_000), 2),
                is_active=True,
            )
            db.session.add(competitor)
            db.session.flush()  # get id for strategy creation

            # Create initial strategy profile
            strategy = self._create_strategy(competitor.id, personality, month=1)
            db.session.add(strategy)
            competitors.append(competitor)

        return competitors

    # ── Pre-cycle preparation ─────────────────────────────────────────────────

    def prepare_competitors(
        self, business_id: int, month_number: int
    ) -> list[dict]:
        """
        Build the list[dict] the competitor_engine needs for this month.
        Includes current state and the active strategy profile.

        Called by the Celery task before running the engine.
        """
        competitors = db.session.execute(
            select(Competitor).where(
                Competitor.business_id == business_id,
                Competitor.is_active == True,
            )
        ).scalars().all()

        result = []
        for comp in competitors:
            # Load most recent snapshot for context
            last_snap = db.session.execute(
                select(CompetitorSnapshot)
                .where(CompetitorSnapshot.competitor_id == comp.id)
                .order_by(CompetitorSnapshot.month_number.desc())
                .limit(1)
            ).scalar_one_or_none()

            # Load active strategy
            strategy = db.session.execute(
                select(CompetitorStrategy)
                .where(CompetitorStrategy.competitor_id == comp.id)
                .order_by(CompetitorStrategy.effective_from_month.desc())
                .limit(1)
            ).scalar_one_or_none()

            result.append({
                "id": comp.id,
                "name": comp.name,
                "personality": comp.personality.value,
                "aggression_level": comp.aggression_level,
                "price": float(comp.current_price),
                "current_price": float(comp.current_price),
                "market_share_pct": float(comp.current_market_share_pct),
                "current_market_share_pct": float(comp.current_market_share_pct),
                "reputation": float(comp.current_reputation),
                "current_reputation": float(comp.current_reputation),
                "quality_tier": last_snap.quality_tier if last_snap else 5,
                "marketing_intensity": last_snap.marketing_intensity if last_snap else "medium",
                "strategy": {
                    "price_competition_weight": float(strategy.price_competition_weight) if strategy else 0.5,
                    "quality_investment_weight": float(strategy.quality_investment_weight) if strategy else 0.5,
                    "marketing_weight": float(strategy.marketing_weight) if strategy else 0.5,
                    "price_undercut_threshold_pct": float(strategy.price_undercut_threshold_pct) if strategy else 5.0,
                } if strategy else {},
            })

        return result

    # ── Post-cycle recording ──────────────────────────────────────────────────

    def record_results(
        self,
        business_id: int,
        month_number: int,
        comp_result: CompetitorResult,
        player_decision_price: float,
    ) -> list[dict]:
        """
        After the simulation cycle:
          1. Write CompetitorSnapshot rows
          2. Update Competitor.current_* fields
          3. Check for personality evolution triggers
          4. Generate news feed announcements
          5. Return announcements for the Event table

        Returns list of announcement dicts for the news feed.
        """
        competitors = db.session.execute(
            select(Competitor).where(
                Competitor.business_id == business_id,
                Competitor.is_active == True,
            )
        ).scalars().all()

        announcements = []
        comp_actions_by_id = {
            a["competitor_id"]: a for a in comp_result.competitor_actions
        }

        for comp in competitors:
            action = comp_actions_by_id.get(comp.id, {})
            new_share = action.get("new_market_share_pct", float(comp.current_market_share_pct))
            new_price = action.get("new_price", float(comp.current_price))

            # Write snapshot
            snap = CompetitorSnapshot(
                competitor_id=comp.id,
                month_number=month_number,
                price=new_price,
                market_share_pct=new_share,
                reputation=float(comp.current_reputation),
                estimated_revenue=self._estimate_revenue(new_share, comp_result.total_market_units, new_price),
                marketing_intensity=self._marketing_intensity(comp.personality),
                quality_tier=self._current_quality_tier(comp, month_number),
            )
            db.session.add(snap)

            # Update live competitor state
            share_delta = new_share - float(comp.current_market_share_pct)
            comp.current_price = new_price
            comp.current_market_share_pct = new_share

            # Evolve reputation slowly
            comp.current_reputation = min(
                100.0,
                max(0.0, float(comp.current_reputation) + random.uniform(-1.5, 1.5))
            )

            # Check for personality evolution
            self._check_personality_evolution(comp, share_delta, month_number)

            # Generate announcement if significant action occurred
            announcement = self._generate_announcement(
                comp, action, share_delta, player_decision_price, month_number
            )
            if announcement:
                announcements.append(announcement)

        return announcements

    # ── Player behaviour memory ───────────────────────────────────────────────

    def get_player_behaviour_profile(
        self, business_id: int, last_n_months: int = 6
    ) -> dict:
        """
        Analyse recent player decisions to build a behaviour profile.
        Competitors use this to calibrate their responses.

        Returns:
            dict with:
              avg_price_change_pct:   how aggressively player adjusts price
              avg_marketing_spend:    player's typical marketing investment
              tends_to_underinvest:   True if player consistently cuts costs
              price_trend:            'raising' | 'cutting' | 'stable'
        """
        decisions = db.session.execute(
            select(MonthlyDecision)
            .join(SimulationMonth,
                  MonthlyDecision.simulation_month_id == SimulationMonth.id)
            .where(SimulationMonth.business_id == business_id)
            .order_by(SimulationMonth.month_number.desc())
            .limit(last_n_months)
        ).scalars().all()

        if not decisions:
            return {
                "avg_price_change_pct": 0.0,
                "avg_marketing_spend": 0.0,
                "tends_to_underinvest": False,
                "price_trend": "stable",
            }

        prices = [float(d.product_price) for d in decisions if d.product_price]
        marketing = [float(d.marketing_spend) for d in decisions]

        # Compute price trend
        if len(prices) >= 2:
            price_change = (prices[0] - prices[-1]) / prices[-1] * 100
            if price_change > 5:
                trend = "raising"
            elif price_change < -5:
                trend = "cutting"
            else:
                trend = "stable"
        else:
            trend = "stable"
            price_change = 0.0

        avg_marketing = sum(marketing) / len(marketing) if marketing else 0
        tends_to_underinvest = avg_marketing < 50_000

        return {
            "avg_price_change_pct": round(price_change, 2),
            "avg_marketing_spend": round(avg_marketing, 2),
            "tends_to_underinvest": tends_to_underinvest,
            "price_trend": trend,
        }

    # ── Private helpers ───────────────────────────────────────────────────────

    def _select_personality_mix(
        self, count: int
    ) -> list[CompetitorPersonality]:
        """
        Always include AGGRESSIVE and CONSERVATIVE.
        Fill remaining with random picks from other personalities.
        """
        required = [
            CompetitorPersonality.AGGRESSIVE,
            CompetitorPersonality.CONSERVATIVE,
        ]
        others = [
            CompetitorPersonality.INNOVATIVE,
            CompetitorPersonality.OPPORTUNISTIC,
            CompetitorPersonality.NICHE,
        ]
        extra = random.sample(others, min(count - 2, len(others)))
        return (required + extra)[:count]

    def _starting_price_offset(
        self, personality: CompetitorPersonality
    ) -> float:
        """Multiplier applied to player's starting price for competitor."""
        offsets = {
            CompetitorPersonality.AGGRESSIVE:    random.uniform(0.88, 0.96),
            CompetitorPersonality.INNOVATIVE:    random.uniform(1.10, 1.25),
            CompetitorPersonality.CONSERVATIVE:  random.uniform(0.97, 1.05),
            CompetitorPersonality.OPPORTUNISTIC: random.uniform(0.93, 1.02),
            CompetitorPersonality.NICHE:         random.uniform(1.05, 1.20),
        }
        return offsets.get(personality, 1.0)

    def _starting_aggression(
        self, personality: CompetitorPersonality
    ) -> int:
        """Initial aggression level (1–5) by personality."""
        levels = {
            CompetitorPersonality.AGGRESSIVE:    random.randint(4, 5),
            CompetitorPersonality.INNOVATIVE:    random.randint(2, 3),
            CompetitorPersonality.CONSERVATIVE:  random.randint(1, 2),
            CompetitorPersonality.OPPORTUNISTIC: random.randint(3, 4),
            CompetitorPersonality.NICHE:         random.randint(2, 3),
        }
        return levels.get(personality, 3)

    def _create_strategy(
        self,
        competitor_id: int,
        personality: CompetitorPersonality,
        month: int,
    ) -> CompetitorStrategy:
        """Create an initial strategy profile based on personality."""
        profiles = {
            CompetitorPersonality.AGGRESSIVE: {
                "price_competition_weight": 0.85,
                "quality_investment_weight": 0.20,
                "marketing_weight": 0.80,
                "expansion_weight": 0.50,
                "rd_weight": 0.10,
                "price_undercut_threshold_pct": 3.0,
                "market_share_defend_threshold_pct": 5.0,
            },
            CompetitorPersonality.INNOVATIVE: {
                "price_competition_weight": 0.20,
                "quality_investment_weight": 0.95,
                "marketing_weight": 0.50,
                "expansion_weight": 0.40,
                "rd_weight": 0.90,
                "price_undercut_threshold_pct": 15.0,
                "market_share_defend_threshold_pct": 15.0,
            },
            CompetitorPersonality.CONSERVATIVE: {
                "price_competition_weight": 0.30,
                "quality_investment_weight": 0.40,
                "marketing_weight": 0.30,
                "expansion_weight": 0.20,
                "rd_weight": 0.20,
                "price_undercut_threshold_pct": 12.0,
                "market_share_defend_threshold_pct": 20.0,
            },
            CompetitorPersonality.OPPORTUNISTIC: {
                "price_competition_weight": 0.65,
                "quality_investment_weight": 0.35,
                "marketing_weight": 0.65,
                "expansion_weight": 0.45,
                "rd_weight": 0.30,
                "price_undercut_threshold_pct": 6.0,
                "market_share_defend_threshold_pct": 8.0,
            },
            CompetitorPersonality.NICHE: {
                "price_competition_weight": 0.25,
                "quality_investment_weight": 0.75,
                "marketing_weight": 0.40,
                "expansion_weight": 0.30,
                "rd_weight": 0.50,
                "price_undercut_threshold_pct": 20.0,
                "market_share_defend_threshold_pct": 5.0,
            },
        }
        p = profiles.get(personality, profiles[CompetitorPersonality.CONSERVATIVE])
        return CompetitorStrategy(
            competitor_id=competitor_id,
            effective_from_month=month,
            **p,
        )

    def _check_personality_evolution(
        self,
        comp: Competitor,
        share_delta: float,
        month_number: int,
    ) -> None:
        """
        Evolve aggression level based on sustained market share loss.
        A competitor losing share 3 months in a row becomes more aggressive.
        A competitor with growing share becomes more confident (less reactive).
        """
        if share_delta < -3.0:
            comp.aggression_level = min(5, comp.aggression_level + 1)
        elif share_delta > 3.0:
            comp.aggression_level = max(1, comp.aggression_level - 1)

    def _generate_announcement(
        self,
        comp: Competitor,
        action: dict,
        share_delta: float,
        player_price: float,
        month_number: int,
    ) -> dict | None:
        """
        Generate a news feed announcement for significant competitor moves.
        Only fires for actions that are meaningful to the player.
        """
        if not action:
            return None

        new_price = action.get("new_price", float(comp.current_price))
        old_price = action.get("old_price", new_price)
        price_change_pct = ((new_price - old_price) / old_price * 100) if old_price > 0 else 0

        # Price cut ≥ 5% — worth announcing
        if price_change_pct <= -5.0:
            return {
                "code": f"COMP_PRICE_CUT_{comp.id}",
                "title": f"{comp.name} cuts prices by {abs(price_change_pct):.1f}%",
                "description": (
                    f"{comp.name} has reduced their price from "
                    f"₦{old_price:,.0f} to ₦{new_price:,.0f} this month. "
                    f"This may affect your market share."
                ),
                "category": "competitive",
                "severity": "moderate" if abs(price_change_pct) < 10 else "major",
                "is_positive": False,
                "effect_json": {},
            }

        # Large market share gain
        if share_delta > 5.0:
            return {
                "code": f"COMP_SURGE_{comp.id}",
                "title": f"{comp.name} surges in market share",
                "description": (
                    f"{comp.name} gained {share_delta:.1f}% market share this month, "
                    f"now at {float(comp.current_market_share_pct):.1f}%. "
                    f"Review your competitive position."
                ),
                "category": "competitive",
                "severity": "moderate",
                "is_positive": False,
                "effect_json": {},
            }

        return None

    def _estimate_revenue(
        self, market_share_pct: float, total_units: int, price: float
    ) -> float:
        """Estimate competitor revenue from market share and total market."""
        units = int(total_units * market_share_pct / 100)
        return round(units * price, 2)

    def _marketing_intensity(
        self, personality: CompetitorPersonality
    ) -> str:
        intensities = {
            CompetitorPersonality.AGGRESSIVE:    "high",
            CompetitorPersonality.INNOVATIVE:    "medium",
            CompetitorPersonality.CONSERVATIVE:  "low",
            CompetitorPersonality.OPPORTUNISTIC: "medium",
            CompetitorPersonality.NICHE:         "low",
        }
        return intensities.get(personality, "medium")

    def _current_quality_tier(
        self, comp: Competitor, month_number: int
    ) -> int:
        """
        INNOVATIVE competitors improve quality over time.
        Others stay roughly static.
        """
        base = 5
        if comp.personality == CompetitorPersonality.INNOVATIVE:
            # Gains 1 quality tier every 6 months
            base = min(10, 5 + (month_number // 6))
        elif comp.personality == CompetitorPersonality.NICHE:
            base = 7  # niches start with higher quality
        elif comp.personality == CompetitorPersonality.AGGRESSIVE:
            base = 4  # aggressive cut corners on quality
        return base