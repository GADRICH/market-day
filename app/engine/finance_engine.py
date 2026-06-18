"""
app/engine/finance_engine.py

Finance Engine — sixth in the simulation sequence.

Takes all revenue and expense figures from upstream engines and computes:
  - Fixed operating expenses (rent, utilities)
  - Loan interest and principal repayment
  - Net cash position at month end
  - Total assets and liabilities
  - Balance sheet snapshot

This engine is the only one that has knowledge of loan obligations.
The orchestrator pre-loads total_monthly_loan_payments into BusinessState.

Fixed cost model
----------------
Rent and utilities are sized relative to the business's employee count
and business type. They represent the overhead floor that exists regardless
of revenue. In later milestones these can be made configurable.

    rent_expense      = base_rent × (1 + employee_count / 50) × cost_multiplier
    utilities_expense = base_utilities × cost_multiplier

Cash flow
---------
    cash_end = cash_start
             + revenue
             - cogs
             - salary_expense
             - marketing_spend
             - quality_investment
             - training_spend
             - rd_spend
             - expansion_investment
             - rent_expense
             - utilities_expense
             - loan_principal_payment
             - loan_interest_expense
             - extra_loan_repayment
             + loan_proceeds (if new loan approved)
             +/- other event cash effects

Balance sheet
-------------
    total_assets      = cash_end + inventory_value
    total_liabilities = outstanding_loan_balance
    net_worth         = total_assets - total_liabilities
"""

from __future__ import annotations
from app.engine import FinanceResult, EventModifiers, EngineError
from app.engine.orchestrator import BusinessState, DecisionState, EngineResult as OrchestratorEngineResult


# Base fixed costs — scaled by employee count and business type
BASE_RENT_PER_MONTH      = 150_000   # ₦150k base monthly rent
BASE_UTILITIES_PER_MONTH = 40_000    # ₦40k base utilities
EMPLOYEE_RENT_SCALING    = 50        # one additional rent unit per 50 employees
INVENTORY_COST_RATE      = 0.40      # inventory value = closing_units × unit_cost × this rate


class FinanceEngine:
    """
    Computes end-of-month cash, assets, liabilities.
    Runs sixth — after inventory, before reputation.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        partial_result: OrchestratorEngineResult,
        event_mods: EventModifiers,
    ) -> FinanceResult:
        """
        Args:
            business:        business snapshot (has current_cash, loan payments)
            decision:        player decisions (all spend decisions)
            partial_result:  EngineResult with revenue, cogs, expenses filled so far
            event_mods:      event modifiers (cost_multiplier)

        Returns:
            FinanceResult
        """
        self._validate(business)

        # ── Fixed operating costs ─────────────────────────────────────────────
        rent_expense = self._compute_rent(business, event_mods)
        utilities_expense = self._compute_utilities(event_mods)

        # ── Loan obligations ──────────────────────────────────────────────────
        # business.total_monthly_loan_payments already includes principal + interest
        # We split it for reporting: interest is ~(balance × monthly_rate)
        # For the finance engine, we take the total and estimate the interest portion.
        # Full amortization per loan is handled by loan_service separately.
        loan_total_payment = business.total_monthly_loan_payments
        # Estimate interest portion: assume 40% of monthly payment is interest (simplified)
        # The loan_service will do precise amortization separately.
        loan_interest_expense = loan_total_payment * 0.40
        loan_principal_payment = loan_total_payment * 0.60

        extra_repayment = float(decision.extra_loan_repayment)

        # ── Cash flow ─────────────────────────────────────────────────────────
        cash_start = business.current_cash

        total_outflows = (
            partial_result.cogs
            + partial_result.salary_expense
            + partial_result.marketing_expense
            + float(decision.quality_investment)
            + float(decision.training_spend)
            + float(decision.rd_spend)
            + float(decision.expansion_investment)
            + rent_expense
            + utilities_expense
            + loan_total_payment
            + extra_repayment
        )

        cash_end = cash_start + partial_result.revenue - total_outflows

        # ── Loan proceeds (if approved this month) ────────────────────────────
        # Actual loan approval is handled by loan_service; orchestrator passes
        # the proceeds amount through decision.loan_application_amount if approved.
        # For engine purposes, we treat it as a financing inflow if present.
        # (Approval logic lives in the service layer, not here.)

        # ── Balance sheet ─────────────────────────────────────────────────────
        closing_stock = partial_result.closing_stock if hasattr(partial_result, 'closing_stock') else 0
        inventory_value = closing_stock * business.unit_cost * INVENTORY_COST_RATE

        # Assets: cash + inventory value + fixed asset base (expansion investment)
        expansion_assets = float(decision.expansion_investment) * 0.80  # 20% immediate expense
        total_assets_end = max(0.0, cash_end) + inventory_value + expansion_assets

        # Liabilities: existing liabilities minus principal paid this month
        total_liabilities_end = max(
            0.0,
            business.total_liabilities - loan_principal_payment - extra_repayment
        )

        # Other miscellaneous expenses
        other_expenses = rent_expense + utilities_expense

        return FinanceResult(
            rent_expense=round(rent_expense, 2),
            utilities_expense=round(utilities_expense, 2),
            loan_interest_expense=round(loan_interest_expense, 2),
            other_expenses=round(other_expenses, 2),
            cash_end=round(cash_end, 2),
            total_assets_end=round(total_assets_end, 2),
            total_liabilities_end=round(total_liabilities_end, 2),
        )

    # ── Private methods ───────────────────────────────────────────────────────

    def _validate(self, business: BusinessState) -> None:
        if business.total_monthly_loan_payments < 0:
            raise EngineError(
                f"total_monthly_loan_payments cannot be negative"
            )

    def _compute_rent(
        self, business: BusinessState, event_mods: EventModifiers
    ) -> float:
        """
        Rent scales with employee count — more staff need more space.
        Cost multiplier from events (e.g. inflation) raises it further.
        """
        employee_scaling = 1.0 + (business.employee_count / EMPLOYEE_RENT_SCALING) * 0.1
        return BASE_RENT_PER_MONTH * employee_scaling * event_mods.cost_multiplier

    def _compute_utilities(self, event_mods: EventModifiers) -> float:
        """Utilities scale with the event cost multiplier (fuel prices, etc.)."""
        return BASE_UTILITIES_PER_MONTH * event_mods.cost_multiplier