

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


# ═══════════════════════════════════════════════════════════════════════════════
# REPUTATION ENGINE
# ═══════════════════════════════════════════════════════════════════════════════

class TestReputationEngine:

    @pytest.fixture
    def engine(self):
        return ReputationEngine()

    @pytest.fixture
    def good_result(self):
        """A profitable month, no stockout."""
        r = EngineResult()
        r.net_profit = 300_000
        r.revenue = 2_450_000
        r.units_sold = 1_400
        r.demand_units = 1_400
        r.stockout_occurred = False
        r.stockout_units = 0
        r.average_morale = 72.0
        return r

    @pytest.fixture
    def stockout_result(self):
        """A month with a severe stockout."""
        r = EngineResult()
        r.net_profit = 100_000
        r.revenue = 1_200_000
        r.units_sold = 800
        r.demand_units = 1_600
        r.stockout_occurred = True
        r.stockout_units = 800
        r.average_morale = 60.0
        return r

    def test_high_quality_boosts_reputation(
        self, engine, healthy_business, balanced_decision,
        good_result
    ):
        from dataclasses import replace
        high_quality = replace(healthy_business, quality_level=9)
        low_quality = replace(healthy_business, quality_level=2)

        result_high = engine.compute(high_quality, balanced_decision, good_result, [])
        result_low = engine.compute(low_quality, balanced_decision, good_result, [])

        assert result_high.score > result_low.score
        assert result_high.quality_contribution > result_low.quality_contribution

    def test_stockout_reduces_reputation(
        self, engine, healthy_business, balanced_decision,
        good_result, stockout_result
    ):
        result_clean = engine.compute(
            healthy_business, balanced_decision, good_result, []
        )
        result_stockout = engine.compute(
            healthy_business, balanced_decision, stockout_result, []
        )
        assert result_stockout.score < result_clean.score
        assert result_stockout.service_contribution < result_clean.service_contribution

    def test_negative_event_reduces_reputation(
        self, engine, healthy_business, balanced_decision, good_result
    ):
        bad_event = [{
            "code": "PRODUCT_DEFECT",
            "effect_json": {"reputation_delta": -10.0},
        }]
        result_no_event = engine.compute(
            healthy_business, balanced_decision, good_result, []
        )
        result_bad_event = engine.compute(
            healthy_business, balanced_decision, good_result, bad_event
        )
        assert result_bad_event.score < result_no_event.score
        assert result_bad_event.event_contribution == -10.0

    def test_positive_event_boosts_reputation(
        self, engine, healthy_business, balanced_decision, good_result
    ):
        good_event = [{
            "code": "VIRAL_MOMENT",
            "effect_json": {"reputation_delta": 5.0},
        }]
        result_no_event = engine.compute(
            healthy_business, balanced_decision, good_result, []
        )
        result_good_event = engine.compute(
            healthy_business, balanced_decision, good_result, good_event
        )
        assert result_good_event.score > result_no_event.score

    def test_reputation_clamped_to_100(
        self, engine, healthy_business, balanced_decision, good_result
    ):
        from dataclasses import replace
        perfect_rep = replace(healthy_business, reputation_score=98.0, quality_level=10)
        many_good_events = [
            {"code": "VIRAL", "effect_json": {"reputation_delta": 10.0}},
            {"code": "PRESS",  "effect_json": {"reputation_delta": 8.0}},
        ]
        result = engine.compute(
            perfect_rep, balanced_decision, good_result,
            many_good_events, marketing_reputation_bonus=5.0
        )
        assert result.score <= 100.0

    def test_reputation_clamped_to_zero(
        self, engine, struggling_business, cost_cutting_decision,
        stockout_result
    ):
        from dataclasses import replace
        near_zero = replace(struggling_business, reputation_score=3.0, quality_level=1)
        disaster_events = [
            {"code": "RECALL",   "effect_json": {"reputation_delta": -15.0}},
            {"code": "SCANDAL",  "effect_json": {"reputation_delta": -12.0}},
        ]
        result = engine.compute(
            near_zero, cost_cutting_decision, stockout_result, disaster_events
        )
        assert result.score >= 0.0

    def test_reputation_delta_reflects_change(
        self, engine, healthy_business, balanced_decision, good_result
    ):
        result = engine.compute(
            healthy_business, balanced_decision, good_result, []
        )
        expected_delta = result.score - float(healthy_business.reputation_score)
        assert abs(result.delta - expected_delta) < 0.01

    def test_quality_investment_reduces_decay(
        self, engine, healthy_business, good_result
    ):
        no_invest = DecisionState(
            product_price=2_500.0, production_volume=1_500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        heavy_invest = DecisionState(
            product_price=2_500.0, production_volume=1_500,
            quality_investment=500_000, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=500_000, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result_no = engine.compute(healthy_business, no_invest, good_result, [])
        result_heavy = engine.compute(healthy_business, heavy_invest, good_result, [])
        # Heavy investment in quality and training should offset more decay
        assert result_heavy.decay_amount <= result_no.decay_amount
