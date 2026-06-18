"""
tests/unit/engine/test_economy_engine.py

Unit tests for the EconomyEngine.

Tests verify:
- Neutral inputs produce multipliers at 1.0
- GDP above neutral raises demand multiplier
- High inflation raises cost multiplier
- Low unemployment produces positive wage pressure
- High interest rate produces positive interest premium
- Extreme inputs are clamped within defined bounds
- Invalid inputs raise EngineError
"""

import pytest
from app.engine.economy_engine import EconomyEngine
from app.engine import EngineError
from app.engine.orchestrator import MarketState


@pytest.fixture
def engine() -> EconomyEngine:
    return EconomyEngine()


class TestEconomyEngineNeutral:

    def test_neutral_market_demand_multiplier_is_one(self, engine, neutral_market):
        result = engine.compute(neutral_market)
        # Neutral GDP (2%), neutral confidence (100), neutral unemployment (5%)
        # Pre-set multipliers also 1.0 → result should be 1.0
        assert abs(result.demand_multiplier - 1.0) < 0.05

    def test_neutral_market_cost_multiplier_near_one(self, engine, neutral_market):
        result = engine.compute(neutral_market)
        # 2.5% inflation → cost_multiplier = 1.025
        assert 1.0 < result.cost_multiplier < 1.05

    def test_neutral_market_no_wage_pressure(self, engine, neutral_market):
        result = engine.compute(neutral_market)
        # Unemployment at neutral 5% → no wage pressure
        assert result.wage_pressure == 0.0

    def test_neutral_market_no_interest_premium(self, engine, neutral_market):
        result = engine.compute(neutral_market)
        # Base rate 8% is below the 10% threshold
        assert result.interest_premium == 0.0


class TestEconomyEngineGDP:

    def test_high_gdp_boosts_demand(self, engine, boom_market):
        result = engine.compute(boom_market)
        # GDP 6% (above 2% neutral) + high consumer confidence + pre-set 1.15
        assert result.demand_multiplier > 1.1

    def test_negative_gdp_suppresses_demand(self, engine, recession_market):
        result = engine.compute(recession_market)
        # GDP -1.5%, CC 72, unemployment 14% → demand should be well below 1.0
        assert result.demand_multiplier < 0.90

    def test_demand_multiplier_never_below_floor(self, engine):
        extreme_recession = MarketState(
            month_number=1,
            gdp_growth_pct=-50.0,
            inflation_rate_pct=50.0,
            unemployment_rate_pct=50.0,
            consumer_confidence_idx=10.0,
            base_interest_rate_pct=25.0,
            demand_multiplier=0.5,
            cost_multiplier=1.5,
        )
        result = engine.compute(extreme_recession)
        assert result.demand_multiplier >= 0.5  # combined floor with pre-set

    def test_demand_multiplier_never_above_ceiling(self, engine):
        extreme_boom = MarketState(
            month_number=12,
            gdp_growth_pct=50.0,
            inflation_rate_pct=0.0,
            unemployment_rate_pct=0.5,
            consumer_confidence_idx=200.0,
            base_interest_rate_pct=3.0,
            demand_multiplier=1.8,
            cost_multiplier=1.0,
        )
        result = engine.compute(extreme_boom)
        # Even with extreme boom, internal calc capped at 1.8, pre-set at 1.8
        # Combined can exceed 1.8 since they multiply
        assert result.demand_multiplier <= 4.0  # reasonable upper ceiling


class TestEconomyEngineInflation:

    def test_high_inflation_raises_costs(self, engine, recession_market):
        result = engine.compute(recession_market)
        # 12% inflation + pre-set 1.15 cost multiplier
        assert result.cost_multiplier > 1.20

    def test_cost_multiplier_clamped(self, engine):
        high_inflation = MarketState(
            month_number=6,
            gdp_growth_pct=0.0,
            inflation_rate_pct=100.0,
            unemployment_rate_pct=5.0,
            consumer_confidence_idx=100.0,
            base_interest_rate_pct=8.0,
            demand_multiplier=1.0,
            cost_multiplier=1.5,
        )
        result = engine.compute(high_inflation)
        # Internal clamp at 1.5, pre-set 1.5 → combined 2.25 max
        assert result.cost_multiplier <= 3.0


class TestEconomyEngineWagePressure:

    def test_low_unemployment_creates_wage_pressure(self, engine, boom_market):
        # boom_market has unemployment 3.0% (below 5% neutral)
        result = engine.compute(boom_market)
        assert result.wage_pressure > 0.0

    def test_high_unemployment_no_wage_pressure(self, engine, recession_market):
        # recession_market has unemployment 14%
        result = engine.compute(recession_market)
        assert result.wage_pressure == 0.0

    def test_wage_pressure_proportional_to_tightness(self, engine):
        tight_labour = MarketState(
            month_number=6,
            gdp_growth_pct=2.0,
            inflation_rate_pct=2.5,
            unemployment_rate_pct=2.0,  # very tight
            consumer_confidence_idx=100.0,
            base_interest_rate_pct=8.0,
            demand_multiplier=1.0,
            cost_multiplier=1.0,
        )
        moderate_tight = MarketState(
            month_number=6,
            gdp_growth_pct=2.0,
            inflation_rate_pct=2.5,
            unemployment_rate_pct=4.0,  # slightly tight
            consumer_confidence_idx=100.0,
            base_interest_rate_pct=8.0,
            demand_multiplier=1.0,
            cost_multiplier=1.0,
        )
        result_tight = engine.compute(tight_labour)
        result_moderate = engine.compute(moderate_tight)
        assert result_tight.wage_pressure > result_moderate.wage_pressure


class TestEconomyEngineInterestPremium:

    def test_high_interest_rate_creates_premium(self, engine, recession_market):
        # recession_market has base_interest_rate_pct=18.0
        result = engine.compute(recession_market)
        assert result.interest_premium > 0.0

    def test_below_threshold_no_premium(self, engine, neutral_market):
        # neutral_market has base_interest_rate_pct=8.0 (below 10% threshold)
        result = engine.compute(neutral_market)
        assert result.interest_premium == 0.0


class TestEconomyEngineValidation:

    def test_negative_inflation_raises_error(self, engine):
        with pytest.raises(EngineError):
            engine.compute(MarketState(
                month_number=1,
                gdp_growth_pct=2.0,
                inflation_rate_pct=-5.0,  # invalid
                unemployment_rate_pct=5.0,
                consumer_confidence_idx=100.0,
                base_interest_rate_pct=8.0,
                demand_multiplier=1.0,
                cost_multiplier=1.0,
            ))

    def test_zero_interest_rate_raises_error(self, engine):
        with pytest.raises(EngineError):
            engine.compute(MarketState(
                month_number=1,
                gdp_growth_pct=2.0,
                inflation_rate_pct=2.5,
                unemployment_rate_pct=5.0,
                consumer_confidence_idx=100.0,
                base_interest_rate_pct=0.0,  # invalid
                demand_multiplier=1.0,
                cost_multiplier=1.0,
            ))

    def test_unemployment_over_100_raises_error(self, engine):
        with pytest.raises(EngineError):
            engine.compute(MarketState(
                month_number=1,
                gdp_growth_pct=2.0,
                inflation_rate_pct=2.5,
                unemployment_rate_pct=105.0,  # invalid
                consumer_confidence_idx=100.0,
                base_interest_rate_pct=8.0,
                demand_multiplier=1.0,
                cost_multiplier=1.0,
            ))