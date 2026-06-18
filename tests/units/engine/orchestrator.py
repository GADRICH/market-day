"""
Simulation engine orchestrator.

This is the entry point for the entire monthly simulation cycle.
It runs as a Celery task — no Flask app context is assumed inside
the pure engine methods.

The orchestrator:
1. Loads game state from the DB (via service layer)
2. Passes state to each sub-engine in the correct sequence
3. Collects results
4. Writes results back to the DB

Sub-engine execution order matters:
  economy → events → demand → inventory → employees → finance → reputation → competitors

Economy and events must run first because they set the multipliers
all other engines consume. Finance runs last because it needs all
expense and revenue figures from the other engines.
"""

from __future__ import annotations
import logging
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)


# ─── State dataclasses ────────────────────────────────────────────────────────
# These carry game state through the engine pipeline.
# Using dataclasses keeps the engine pure Python — no ORM objects cross
# the boundary into the engine layer.

@dataclass
class MarketState:
    """Global economy state for this month."""
    month_number: int
    gdp_growth_pct: float
    inflation_rate_pct: float
    unemployment_rate_pct: float
    consumer_confidence_idx: float
    base_interest_rate_pct: float
    demand_multiplier: float
    cost_multiplier: float


@dataclass
class BusinessState:
    """Snapshot of the player's business before the cycle runs."""
    business_id: int
    business_type_id: int
    current_cash: float
    net_worth: float
    total_assets: float
    total_liabilities: float
    reputation_score: float
    market_share_pct: float
    employee_count: int
    current_month: int

    # Product
    product_price: float
    unit_cost: float
    quality_level: int
    production_capacity: int

    # Type characteristics
    base_demand_units: int
    price_elasticity: float
    seasonality_factor: float

    # Active loans
    total_monthly_loan_payments: float


@dataclass
class DecisionState:
    """Player decisions for this month."""
    product_price: float
    production_volume: int
    quality_investment: float
    marketing_spend: float
    marketing_channel: str | None
    employees_to_hire: int
    employees_to_fire: int
    salary_adjustment_pct: float
    training_spend: float
    rd_spend: float
    expansion_investment: float
    extra_loan_repayment: float
    loan_application_amount: float | None


@dataclass
class EngineResult:
    """Aggregated output from all sub-engines."""
    # Revenue
    demand_units: int = 0
    units_sold: int = 0
    revenue: float = 0.0
    cogs: float = 0.0
    gross_profit: float = 0.0

    # Expenses
    salary_expense: float = 0.0
    marketing_expense: float = 0.0
    rent_expense: float = 0.0
    utilities_expense: float = 0.0
    loan_interest_expense: float = 0.0
    quality_expense: float = 0.0
    training_expense: float = 0.0
    rd_expense: float = 0.0
    other_expenses: float = 0.0
    total_expenses: float = 0.0

    # Profitability
    operating_profit: float = 0.0
    net_profit: float = 0.0
    profit_margin_pct: float = 0.0

    # Balance sheet
    cash_end: float = 0.0
    total_assets_end: float = 0.0
    total_liabilities_end: float = 0.0
    net_worth_end: float = 0.0

    # Operational
    units_produced: int = 0
    opening_stock: int = 0
    closing_stock: int = 0
    units_spoiled: int = 0
    stockout_units: int = 0
    stockout_occurred: bool = False

    # Market metrics
    market_share_pct: float = 0.0
    customer_satisfaction: float = 50.0
    reputation_score_end: float = 50.0

    # HR
    employees_hired: int = 0
    employees_fired: int = 0
    employees_resigned: int = 0
    new_employee_count: int = 0
    average_morale: float = 70.0

    # Events fired
    event_codes: list[str] = field(default_factory=list)

    # Metadata
    engine_version: str = "1.0.0"


# ─── Sub-engine interfaces ────────────────────────────────────────────────────
# Each sub-engine is a standalone module. The orchestrator imports and
# calls them in sequence. Sub-engines are pure functions — they take
# state in and return modified state/results out.

class SimulationOrchestrator:
    """
    Coordinates the monthly simulation cycle.

    Called by the Celery task with fully loaded state objects.
    Returns a complete EngineResult.
    """

    ENGINE_VERSION = "1.0.0"

    def run_month(
        self,
        market: MarketState,
        business: BusinessState,
        decision: DecisionState,
        competitors: list[dict],
    ) -> EngineResult:
        """
        Execute the full monthly cycle in the correct engine sequence.

        Args:
            market:      Global economy state for this month
            business:    Player's business snapshot
            decision:    Player's submitted decisions
            competitors: List of competitor state dicts

        Returns:
            EngineResult with all computed values for the month
        """
        result = EngineResult(engine_version=self.ENGINE_VERSION)

        logger.info(
            "Starting simulation cycle",
            extra={
                "business_id": business.business_id,
                "month": market.month_number,
            },
        )

        # ── Step 1: Economy modifiers ─────────────────────────────────────────
        # Consumer confidence and inflation affect demand and costs.
        from app.engine.economy_engine import EconomyEngine
        economy_mods = EconomyEngine().compute(market)

        # ── Step 2: Random events ─────────────────────────────────────────────
        # Events apply modifiers before demand and costs are calculated.
        from app.engine.event_engine import EventEngine
        event_engine = EventEngine()
        fired_events, event_mods = event_engine.generate_events(
            business, market, economy_mods
        )
        result.event_codes = [e["code"] for e in fired_events]

        # ── Step 3: Employee changes ──────────────────────────────────────────
        from app.engine.employee_engine import EmployeeEngine
        emp_result = EmployeeEngine().compute(business, decision, event_mods)
        result.employees_hired = emp_result.hired
        result.employees_fired = emp_result.fired
        result.employees_resigned = emp_result.resigned
        result.new_employee_count = emp_result.total_count
        result.average_morale = emp_result.average_morale
        result.salary_expense = emp_result.salary_expense

        # ── Step 4: Demand calculation ────────────────────────────────────────
        from app.engine.demand_engine import DemandEngine
        demand_result = DemandEngine().compute(
            business, decision, market, economy_mods, event_mods, emp_result
        )
        result.demand_units = demand_result.demand_units

        # ── Step 5: Inventory and production ─────────────────────────────────
        from app.engine.inventory_engine import InventoryEngine
        inv_result = InventoryEngine().compute(business, decision, demand_result)
        result.units_produced = inv_result.units_produced
        result.opening_stock = inv_result.opening_stock
        result.units_sold = inv_result.units_sold
        result.units_spoiled = inv_result.units_spoiled
        result.closing_stock = inv_result.closing_stock
        result.stockout_units = inv_result.stockout_units
        result.stockout_occurred = inv_result.stockout_occurred

        # ── Step 6: Revenue calculation ───────────────────────────────────────
        result.revenue = result.units_sold * decision.product_price
        result.cogs = result.units_sold * business.unit_cost
        result.gross_profit = result.revenue - result.cogs

        # ── Step 7: Marketing effectiveness ──────────────────────────────────
        from app.engine.marketing_engine import MarketingEngine
        marketing_result = MarketingEngine().compute(
            business, decision, demand_result, market
        )
        result.marketing_expense = decision.marketing_spend

        # ── Step 8: Finance ───────────────────────────────────────────────────
        from app.engine.finance_engine import FinanceEngine
        fin_result = FinanceEngine().compute(
            business, decision, result, event_mods
        )
        result.rent_expense = fin_result.rent_expense
        result.utilities_expense = fin_result.utilities_expense
        result.loan_interest_expense = fin_result.loan_interest_expense
        result.quality_expense = decision.quality_investment
        result.training_expense = decision.training_spend
        result.rd_expense = decision.rd_spend
        result.other_expenses = fin_result.other_expenses
        result.total_expenses = (
            result.salary_expense
            + result.marketing_expense
            + result.rent_expense
            + result.utilities_expense
            + result.loan_interest_expense
            + result.quality_expense
            + result.training_expense
            + result.rd_expense
            + result.other_expenses
        )
        result.operating_profit = result.gross_profit - result.total_expenses
        result.net_profit = result.operating_profit
        result.profit_margin_pct = (
            (result.net_profit / result.revenue * 100)
            if result.revenue > 0 else 0.0
        )
        result.cash_end = fin_result.cash_end
        result.total_assets_end = fin_result.total_assets_end
        result.total_liabilities_end = fin_result.total_liabilities_end
        result.net_worth_end = result.total_assets_end - result.total_liabilities_end

        # ── Step 9: Reputation ────────────────────────────────────────────────
        from app.engine.reputation_engine import ReputationEngine
        rep_result = ReputationEngine().compute(
            business, decision, result, fired_events
        )
        result.reputation_score_end = rep_result.score
        result.customer_satisfaction = rep_result.customer_satisfaction

        # ── Step 10: Market share ─────────────────────────────────────────────
        from app.engine.competitor_engine import CompetitorEngine
        comp_result = CompetitorEngine().compute(
            business, decision, result, competitors, market
        )
        result.market_share_pct = comp_result.player_market_share_pct

        logger.info(
            "Simulation cycle complete",
            extra={
                "business_id": business.business_id,
                "month": market.month_number,
                "net_profit": result.net_profit,
                "cash_end": result.cash_end,
            },
        )

        return result