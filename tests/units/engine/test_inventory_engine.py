
import pytest
from app.engine.inventory_engine import InventoryEngine
from app.engine.reputation_engine import ReputationEngine
from app.engine.competitor_engine import CompetitorEngine
from app.engine import EngineError, DemandResult, EventModifiers
from app.engine.orchestrator import DecisionState, EngineResult


class TestInventoryEngine:

    @pytest.fixture
    def engine(self):
        return InventoryEngine()

    @pytest.fixture
    def demand_1400(self):
        return DemandResult(demand_units=1_400)

    @pytest.fixture
    def demand_2000(self):
        return DemandResult(demand_units=2_000)

    def test_units_sold_capped_by_available(
        self, engine, healthy_business, balanced_decision, demand_2000
    ):
        # production=1500, opening=0 → available=1500, demand=2000
        result = engine.compute(
            healthy_business, balanced_decision, demand_2000,
            opening_stock=0,
        )
        assert result.units_sold == 1_500
        assert result.stockout_occurred is True
        assert result.stockout_units == 500

    def test_no_stockout_when_supply_exceeds_demand(
        self, engine, healthy_business, balanced_decision, demand_1400
    ):
        # production=1500, demand=1400 → sold=1400, no stockout
        result = engine.compute(
            healthy_business, balanced_decision, demand_1400,
            opening_stock=0,
        )
        assert result.units_sold == 1_400
        assert result.stockout_occurred is False
        assert result.stockout_units == 0

    def test_opening_stock_carries_forward(
        self, engine, healthy_business, demand_1400
    ):
        low_production = DecisionState(
            product_price=2_500.0, production_volume=500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result = engine.compute(
            healthy_business, low_production, demand_1400,
            opening_stock=1_000,    # 1000 carried forward
        )
        assert result.opening_stock == 1_000
        assert result.units_available == 1_500   # 1000 + 500 produced
        assert result.units_sold == 1_400

    def test_production_capped_by_capacity(
        self, engine, healthy_business, demand_1400
    ):
        over_capacity = DecisionState(
            product_price=2_500.0, production_volume=9_999,  # way over cap
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        result = engine.compute(
            healthy_business, over_capacity, demand_1400,
        )
        # Capacity is 2000
        assert result.units_produced <= healthy_business.production_capacity

    def test_event_reduces_production_capacity(
        self, engine, healthy_business, balanced_decision, demand_1400
    ):
        power_cut = EventModifiers(production_capacity_multiplier=0.60)
        result = engine.compute(
            healthy_business, balanced_decision, demand_1400,
            event_mods=power_cut,
        )
        # balanced_decision production=1500, capacity=2000 × 0.6 = 1200
        assert result.units_produced <= 1_200

    def test_spoilage_reduces_closing_stock(
        self, engine, healthy_business, demand_1400
    ):
        low_demand = DecisionState(
            product_price=2_500.0, production_volume=1_500,
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        small_demand = DemandResult(demand_units=500)
        result = engine.compute(
            healthy_business, low_demand, small_demand,
            opening_stock=0,
        )
        # 1500 produced, 500 sold, 1000 remaining before spoilage
        # spoilage = 2% × 1000 = 20
        assert result.units_spoiled > 0
        assert result.closing_stock < 1_000

    def test_negative_production_raises_error(
        self, engine, healthy_business, demand_1400
    ):
        bad_decision = DecisionState(
            product_price=2_500.0, production_volume=-100,  # invalid
            quality_investment=0, marketing_spend=0,
            marketing_channel=None, employees_to_hire=0,
            employees_to_fire=0, salary_adjustment_pct=0,
            training_spend=0, rd_spend=0,
            expansion_investment=0, extra_loan_repayment=0,
            loan_application_amount=None,
        )
        with pytest.raises(EngineError):
            engine.compute(healthy_business, bad_decision, demand_1400)

    def test_closing_stock_never_negative(
        self, engine, healthy_business, balanced_decision
    ):
        zero_demand = DemandResult(demand_units=0)
        result = engine.compute(
            healthy_business, balanced_decision, zero_demand,
            opening_stock=0,
        )
        assert result.closing_stock >= 0