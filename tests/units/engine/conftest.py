"""
tests/unit/engine/conftest.py

Shared pytest fixtures for all simulation engine tests.

Every engine test imports its inputs from here.
This keeps test data consistent — if the orchestrator dataclasses
change shape, only this file needs updating.
"""

import pytest
from app.engine.orchestrator import (
    MarketState,
    BusinessState,
    DecisionState,
)
from app.engine import (
    EconomyModifiers,
    EventModifiers,
    EmployeeResult,
    DemandResult,
    InventoryResult,
    EngineResult,
)


# ── Market states ─────────────────────────────────────────────────────────────

@pytest.fixture
def neutral_market() -> MarketState:
    """Completely neutral macro environment — all multipliers at 1.0."""
    return MarketState(
        month_number=6,
        gdp_growth_pct=2.0,
        inflation_rate_pct=2.5,
        unemployment_rate_pct=5.0,
        consumer_confidence_idx=100.0,
        base_interest_rate_pct=8.0,
        demand_multiplier=1.0,
        cost_multiplier=1.0,
    )


@pytest.fixture
def recession_market() -> MarketState:
    """Recessionary conditions — high unemployment, low confidence."""
    return MarketState(
        month_number=6,
        gdp_growth_pct=-1.5,
        inflation_rate_pct=12.0,
        unemployment_rate_pct=14.0,
        consumer_confidence_idx=72.0,
        base_interest_rate_pct=18.0,
        demand_multiplier=0.85,
        cost_multiplier=1.15,
    )


@pytest.fixture
def boom_market() -> MarketState:
    """Economic boom — high confidence, low unemployment."""
    return MarketState(
        month_number=11,        # November — festive season
        gdp_growth_pct=6.0,
        inflation_rate_pct=3.0,
        unemployment_rate_pct=3.0,
        consumer_confidence_idx=128.0,
        base_interest_rate_pct=6.0,
        demand_multiplier=1.15,
        cost_multiplier=1.02,
    )


# ── Business states ───────────────────────────────────────────────────────────

@pytest.fixture
def healthy_business() -> BusinessState:
    """A well-run business mid-game."""
    return BusinessState(
        business_id=1,
        business_type_id=1,
        current_cash=1_500_000,
        net_worth=3_200_000,
        total_assets=4_000_000,
        total_liabilities=800_000,
        reputation_score=72.0,
        market_share_pct=23.0,
        employee_count=20,
        current_month=8,
        product_price=2_500.0,
        unit_cost=1_200.0,
        quality_level=6,
        production_capacity=2_000,
        base_demand_units=1_500,
        price_elasticity=1.5,
        seasonality_factor=1.0,
        total_monthly_loan_payments=120_000,
    )


@pytest.fixture
def struggling_business() -> BusinessState:
    """A business with low cash, poor reputation, and weak morale."""
    return BusinessState(
        business_id=2,
        business_type_id=1,
        current_cash=80_000,
        net_worth=200_000,
        total_assets=500_000,
        total_liabilities=300_000,
        reputation_score=28.0,
        market_share_pct=8.0,
        employee_count=5,
        current_month=12,
        product_price=1_800.0,
        unit_cost=1_400.0,
        quality_level=3,
        production_capacity=600,
        base_demand_units=1_500,
        price_elasticity=1.5,
        seasonality_factor=1.0,
        total_monthly_loan_payments=200_000,
    )


@pytest.fixture
def new_business() -> BusinessState:
    """Month-1 startup — no history, default values."""
    return BusinessState(
        business_id=3,
        business_type_id=1,
        current_cash=2_000_000,
        net_worth=2_000_000,
        total_assets=2_000_000,
        total_liabilities=0,
        reputation_score=50.0,
        market_share_pct=0.0,
        employee_count=3,
        current_month=1,
        product_price=2_000.0,
        unit_cost=1_000.0,
        quality_level=5,
        production_capacity=1_000,
        base_demand_units=1_500,
        price_elasticity=1.5,
        seasonality_factor=1.0,
        total_monthly_loan_payments=0,
    )


# ── Decision states ───────────────────────────────────────────────────────────

@pytest.fixture
def balanced_decision() -> DecisionState:
    """Reasonable, balanced decisions — moderate spend across all areas."""
    return DecisionState(
        product_price=2_500.0,
        production_volume=1_500,
        quality_investment=50_000,
        marketing_spend=120_000,
        marketing_channel="social_media",
        employees_to_hire=2,
        employees_to_fire=0,
        salary_adjustment_pct=5.0,
        training_spend=30_000,
        rd_spend=20_000,
        expansion_investment=0,
        extra_loan_repayment=0,
        loan_application_amount=None,
    )


@pytest.fixture
def aggressive_growth_decision() -> DecisionState:
    """High marketing, high production, price cut to grab market share."""
    return DecisionState(
        product_price=1_900.0,
        production_volume=2_000,
        quality_investment=0,
        marketing_spend=400_000,
        marketing_channel="traditional",
        employees_to_hire=5,
        employees_to_fire=0,
        salary_adjustment_pct=10.0,
        training_spend=0,
        rd_spend=0,
        expansion_investment=200_000,
        extra_loan_repayment=0,
        loan_application_amount=500_000,
    )


@pytest.fixture
def cost_cutting_decision() -> DecisionState:
    """Survival mode — cut costs, fire staff, minimal spend."""
    return DecisionState(
        product_price=2_200.0,
        production_volume=600,
        quality_investment=0,
        marketing_spend=20_000,
        marketing_channel=None,
        employees_to_hire=0,
        employees_to_fire=3,
        salary_adjustment_pct=-10.0,
        training_spend=0,
        rd_spend=0,
        expansion_investment=0,
        extra_loan_repayment=50_000,
        loan_application_amount=None,
    )


# ── Pre-built modifier fixtures ───────────────────────────────────────────────

@pytest.fixture
def neutral_economy_mods() -> EconomyModifiers:
    return EconomyModifiers(
        demand_multiplier=1.0,
        cost_multiplier=1.0,
        interest_premium=0.0,
        wage_pressure=0.0,
    )


@pytest.fixture
def stressed_economy_mods() -> EconomyModifiers:
    return EconomyModifiers(
        demand_multiplier=0.82,
        cost_multiplier=1.18,
        interest_premium=0.04,
        wage_pressure=0.0,
    )


@pytest.fixture
def neutral_event_mods() -> EventModifiers:
    return EventModifiers()


@pytest.fixture
def negative_event_mods() -> EventModifiers:
    return EventModifiers(
        revenue_multiplier=0.85,
        cost_multiplier=1.12,
        demand_multiplier=0.90,
        reputation_delta=-8.0,
        morale_delta=-10.0,
        production_capacity_multiplier=0.75,
    )


@pytest.fixture
def baseline_employee_result() -> EmployeeResult:
    return EmployeeResult(
        hired=0,
        fired=0,
        resigned=0,
        total_count=20,
        average_morale=70.0,
        average_productivity=70.0,
        salary_expense=1_600_000,
        training_expense=30_000,
        productivity_multiplier=1.0,
    )


@pytest.fixture
def baseline_demand_result() -> DemandResult:
    return DemandResult(
        demand_units=1_400,
        price_elasticity_factor=1.0,
        marketing_boost=0.08,
        quality_boost=0.04,
        reputation_boost=0.15,
        seasonal_multiplier=1.0,
    )