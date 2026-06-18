
"""
tests/unit/engine/test_inventory_engine.py
tests/unit/engine/test_reputation_engine.py
tests/unit/engine/test_competitor_engine.py

Combined test file for the three remaining core engines.
Each engine has its own class-based test group.
"""

import pytest
from app.engine.inventory_engine import InventoryEngine
from app.engine.reputation_engine import ReputationEngine
from app.engine.competitor_engine import CompetitorEngine
from app.engine import EngineError, DemandResult, EventModifiers
from app.engine.orchestrator import DecisionState, EngineResult
from tests.units.engine.conftest import healthy_business   # Added this as it was showing an undefined Error


# ═══════════════════════════════════════════════════════════════════════════════
# COMPETITOR ENGINE
# ═══════════════════════════════════════════════════════════════════════════════

class TestCompetitorEngine:

    @pytest.fixture
    def engine(self):
        return CompetitorEngine()

    @pytest.fixture
    def three_competitors(self):
        return [
            {
                "id": 10, "name": "FastMart",
                "personality": "aggressive", "aggression_level": 5,
                "price": 2_200.0, "market_share_pct": 31.0,
                "reputation": 55.0, "quality_tier": 5,
                "current_price": 2_200.0, "current_reputation": 55.0,
                "current_market_share_pct": 31.0,
            },
            {
                "id": 11, "name": "TechNova",
                "personality": "innovative", "aggression_level": 2,
                "price": 3_100.0, "market_share_pct": 28.0,
                "reputation": 78.0, "quality_tier": 9,
                "current_price": 3_100.0, "current_reputation": 78.0,
                "current_market_share_pct": 28.0,
            },
            {
                "id": 12, "name": "SwiftDeal",
                "personality": "conservative", "aggression_level": 2,
                "price": 2_400.0, "market_share_pct": 17.0,
                "reputation": 60.0, "quality_tier": 5,
                "current_price": 2_400.0, "current_reputation": 60.0,
                "current_market_share_pct": 17.0,
            },
        ]

    @pytest.fixture
    def partial_result(self):
        r = EngineResult()
        r.revenue = 2_450_000
        r.net_profit = 318_000
        r.demand_units = 1_400
        r.units_sold = 1_400
        r.stockout_occurred = False
        r.stockout_units = 0
        r.average_morale = 70.0
        return r

    def test_market_shares_sum_to_100(
        self, engine, healthy_business, balanced_decision,
        neutral_market, partial_result, three_competitors
    ):
        result = engine.compute(
            healthy_business, balanced_decision, partial_result,
            three_competitors, neutral_market
        )
        comp_shares = sum(a["new_market_share_pct"] for a in result.competitor_actions)
        total = result.player_market_share_pct + comp_shares
        assert abs(total - 100.0) < 0.5   # allow small rounding error

    def test_player_share_positive(
        self, engine, healthy_business, balanced_decision,
        neutral_market, partial_result, three_competitors
    ):
        result = engine.compute(
            healthy_business, balanced_decision, partial_result,
            three_competitors, neutral_market
        )
        assert result.player_market_share_pct > 0.0

    def test_no_competitors_gives_full_share(
        self, engine, healthy_business, balanced_decision,
        neutral_market, partial_result
    ):
        result = engine.compute(
            healthy_business, balanced_decision, partial_result,
            [], neutral_market
        )
        assert result.player_market_share_pct == 100.0

    def test_aggressive_competitor_undercuts_on_high_price(
        self, engine, healthy_business, neutral_market,
        partial_result, three_competitors
    ):
        # Set player price very high — aggressive competitor should undercut
        high_price_decision = DecisionState(
            product_price=5_000.0, production_volume=1_500,
            quality_investment=0, marketing_spend=100_000,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result = engine.compute(
            healthy_business, high_price_decision, partial_result,
            three_competitors, neutral_market
        )
        fastmart_action = next(
            a for a in result.competitor_actions if a["name"] == "FastMart"
        )
        # Aggressive competitor should reduce price when player is expensive
        assert fastmart_action["new_price"] < fastmart_action["old_price"]

    def test_low_reputation_hurts_market_share(
        self, engine, struggling_business, balanced_decision,
        neutral_market, partial_result, three_competitors
    ):
        result_struggling = engine.compute(
            struggling_business, balanced_decision, partial_result,
            three_competitors, neutral_market
        )
        result_healthy = engine.compute(
            healthy_business, balanced_decision, partial_result,
            three_competitors, neutral_market
        )
        assert result_struggling.player_market_share_pct < result_healthy.player_market_share_pct

    def test_competitor_actions_have_required_fields(
        self, engine, healthy_business, balanced_decision,
        neutral_market, partial_result, three_competitors
    ):
        result = engine.compute(
            healthy_business, balanced_decision, partial_result,
            three_competitors, neutral_market
        )
        for action in result.competitor_actions:
            assert "competitor_id" in action
            assert "name" in action
            assert "old_price" in action
            assert "new_price" in action
            assert "new_market_share_pct" in action

    def test_stockout_hurts_player_market_share(
        self, engine, healthy_business, balanced_decision,
        neutral_market, three_competitors
    ):
        clean_result = EngineResult()
        clean_result.demand_units = 1_400
        clean_result.units_sold = 1_400
        clean_result.stockout_occurred = False
        clean_result.stockout_units = 0
        clean_result.net_profit = 200_000
        clean_result.revenue = 2_000_000
        clean_result.average_morale = 70.0

        stockout_result = EngineResult()
        stockout_result.demand_units = 1_400
        stockout_result.units_sold = 700
        stockout_result.stockout_occurred = True
        stockout_result.stockout_units = 700
        stockout_result.net_profit = 100_000
        stockout_result.revenue = 1_000_000
        stockout_result.average_morale = 65.0

        result_clean = engine.compute(
            healthy_business, balanced_decision, clean_result,
            three_competitors, neutral_market
        )
        result_stockout = engine.compute(
            healthy_business, balanced_decision, stockout_result,
            three_competitors, neutral_market
        )
        assert result_stockout.player_market_share_pct < result_clean.player_market_share_pct