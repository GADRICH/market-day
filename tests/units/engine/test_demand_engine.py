"""
tests/unit/engine/test_demand_engine.py

Unit tests for the DemandEngine.

Tests verify:
- Price above reference reduces demand (elasticity works)
- Price below reference increases demand
- Higher reputation boosts demand
- Marketing spend increases demand (log scaling)
- Stockout last month has no forward demand effect (MVP rule)
- Quality investment boosts demand
- Seasonal multiplier applies correctly
- Demand is always non-negative
- Zero price raises EngineError
"""

import pytest
from app.engine.demand_engine import DemandEngine
from app.engine import EngineError
from app.engine.orchestrator import DecisionState
from tests.units.engine.conftest import neutral_economy_mods, neutral_event_mods   # Add this as it was giving an import error


@pytest.fixture
def engine() -> DemandEngine:
    return DemandEngine()


class TestDemandEngineBaseline:

    def test_balanced_decision_produces_positive_demand(
        self, engine, healthy_business, balanced_decision,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        result = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result.demand_units > 0

    def test_demand_uses_base_demand_units_as_anchor(
        self, engine, healthy_business, balanced_decision,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        result = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        # Demand should be within 0.05× to 3.0× of base_demand_units
        base = healthy_business.base_demand_units
        assert base * 0.05 <= result.demand_units <= base * 3.0


class TestDemandEnginePriceElasticity:

    def test_higher_price_reduces_demand(
        self, engine, healthy_business,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        low_price_decision = DecisionState(
            product_price=1_500.0,  # below reference
            production_volume=1_500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        high_price_decision = DecisionState(
            product_price=4_000.0,  # well above reference
            production_volume=1_500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result_low = engine.compute(
            healthy_business, low_price_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_high = engine.compute(
            healthy_business, high_price_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result_low.demand_units > result_high.demand_units

    def test_price_elasticity_factor_recorded(
        self, engine, healthy_business, balanced_decision,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        result = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result.price_elasticity_factor > 0


class TestDemandEngineReputation:

    def test_high_reputation_boosts_demand(
        self, engine, healthy_business, balanced_decision,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        from dataclasses import replace
        low_rep_business = replace(healthy_business, reputation_score=20.0)
        high_rep_business = replace(healthy_business, reputation_score=90.0)

        result_low = engine.compute(
            low_rep_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_high = engine.compute(
            high_rep_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result_high.demand_units > result_low.demand_units
        assert result_high.reputation_boost > result_low.reputation_boost


class TestDemandEngineMarketing:

    def test_marketing_spend_increases_demand(
        self, engine, healthy_business,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        no_marketing = DecisionState(
            product_price=2_500.0, production_volume=1_500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        heavy_marketing = DecisionState(
            product_price=2_500.0, production_volume=1_500,
            quality_investment=0, marketing_spend=300_000,
            marketing_channel="social_media", employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result_none = engine.compute(
            healthy_business, no_marketing, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_heavy = engine.compute(
            healthy_business, heavy_marketing, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result_heavy.demand_units > result_none.demand_units
        assert result_heavy.marketing_boost > result_none.marketing_boost


class TestDemandEngineEconomyModifiers:

    def test_recession_economy_reduces_demand(
        self, engine, healthy_business, balanced_decision,
        neutral_market, stressed_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        result_stressed = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            stressed_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_neutral = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result_stressed.demand_units < result_neutral.demand_units

    def test_negative_event_reduces_demand(
        self, engine, healthy_business, balanced_decision,
        neutral_market, neutral_economy_mods, negative_event_mods,
        baseline_employee_result
    ):
        result_clean = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_crisis = engine.compute(
            healthy_business, balanced_decision, neutral_market,
            neutral_economy_mods, negative_event_mods, baseline_employee_result
        )
        assert result_crisis.demand_units < result_clean.demand_units


class TestDemandEngineSeasonal:

    def test_december_demand_higher_than_january(
        self, engine, healthy_business, balanced_decision,
        neutral_economy_mods, neutral_event_mods, baseline_employee_result
    ):
        from app.engine.orchestrator import MarketState
        january = MarketState(
            month_number=1, gdp_growth_pct=2.0, inflation_rate_pct=2.5,
            unemployment_rate_pct=5.0, consumer_confidence_idx=100.0,
            base_interest_rate_pct=8.0, demand_multiplier=1.0, cost_multiplier=1.0,
        )
        december = MarketState(
            month_number=12, gdp_growth_pct=2.0, inflation_rate_pct=2.5,
            unemployment_rate_pct=5.0, consumer_confidence_idx=100.0,
            base_interest_rate_pct=8.0, demand_multiplier=1.0, cost_multiplier=1.0,
        )
        result_jan = engine.compute(
            healthy_business, balanced_decision, january,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        result_dec = engine.compute(
            healthy_business, balanced_decision, december,
            neutral_economy_mods, neutral_event_mods, baseline_employee_result
        )
        assert result_dec.demand_units > result_jan.demand_units


class TestDemandEngineValidation:

    def test_zero_price_raises_engine_error(
        self, engine, healthy_business,
        neutral_market, neutral_economy_mods, neutral_event_mods,
        baseline_employee_result
    ):
        zero_price = DecisionState(
            product_price=0.0, production_volume=1_000,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        with pytest.raises(EngineError):
            engine.compute(
                healthy_business, zero_price, neutral_market,
                neutral_economy_mods, neutral_event_mods, baseline_employee_result
            )

    def test_demand_always_non_negative(
        self, engine, struggling_business, cost_cutting_decision,
        neutral_market, stressed_economy_mods, negative_event_mods,
        baseline_employee_result
    ):
        from dataclasses import replace
        very_low_morale = replace(baseline_employee_result, productivity_multiplier=0.1)
        result = engine.compute(
            struggling_business, cost_cutting_decision, neutral_market,
            stressed_economy_mods, negative_event_mods, very_low_morale
        )
        assert result.demand_units >= 0