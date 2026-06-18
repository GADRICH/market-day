"""
app/services/loan_service.py

Loan Service.

Manages the full loan lifecycle:
  1. Credit score calculation
  2. Loan application and approval
  3. Monthly installment calculation (amortization)
  4. Monthly repayment processing
  5. Default detection

Called by:
  - decision_service when loan_application_amount is set
  - tasks.py after each simulation cycle (process repayments)
  - loans blueprint for dashboard display
"""

from __future__ import annotations
import math
from sqlalchemy import select
from app.extensions import db
from app.models.loan import Loan, LoanRepayment, LoanStatus
from app.models.business import Business
from app.models.reporting import AuditLog, AuditAction
from app.exceptions import (
    LoanApplicationDeniedError,
    ExcessiveDebtError,
    InsufficientCashError,
)


# Thresholds
MAX_DEBT_TO_EQUITY_RATIO = 3.0   # refuse loans that would push D/E above this
MIN_CREDIT_SCORE         = 500   # below this → denied
PREMIUM_CREDIT_FLOOR     = 600   # 500–599 → approved with +2% rate premium
MAX_LOAN_TERM_MONTHS     = 36    # maximum loan duration
DEFAULT_TERM_MONTHS      = 24    # default if not specified
MISSED_PAYMENT_LIMIT     = 3     # loans default after this many missed payments


class LoanService:

    # ── Credit score ──────────────────────────────────────────────────────────

    def calculate_credit_score(self, business: Business) -> int:
        """
        Compute a credit score (300–850) based on business health.

        Factors:
          + Net worth (higher = better)
          - Debt-to-equity ratio (higher = worse)
          - Consecutive loss months (recent losses = worse)
          - Missed payments on existing loans (worst penalty)
        """
        score = 650  # base score

        # Net worth bonus — capped at +100
        nw_bonus = min(100, float(business.net_worth) / 100_000 * 5)
        score += nw_bonus

        # Debt-to-equity penalty
        if float(business.total_assets) > 0:
            de_ratio = float(business.total_liabilities) / float(business.total_assets)
            score -= de_ratio * 100 * 2

        # Consecutive loss months penalty
        score -= business.consecutive_loss_months * 20

        # Missed payments penalty — most severe
        active_loans = db.session.execute(
            select(Loan).where(
                Loan.business_id == business.id,
                Loan.status.in_([LoanStatus.ACTIVE, LoanStatus.DEFAULTED]),
            )
        ).scalars().all()

        total_missed = sum(loan.missed_payments for loan in active_loans)
        score -= total_missed * 30

        return max(300, min(850, int(score)))

    # ── Application ───────────────────────────────────────────────────────────

    def apply(
        self,
        business: Business,
        principal: float,
        term_months: int | None = None,
        base_interest_rate: float = 9.0,
    ) -> Loan:
        """
        Process a loan application.

        Raises:
            LoanApplicationDeniedError: credit score too low
            ExcessiveDebtError: would breach max D/E ratio
        """
        term_months = term_months or DEFAULT_TERM_MONTHS
        term_months = min(term_months, MAX_LOAN_TERM_MONTHS)

        credit_score = self.calculate_credit_score(business)

        # Check approval threshold
        if credit_score < MIN_CREDIT_SCORE:
            raise LoanApplicationDeniedError(
                f"credit score {credit_score} is below the minimum of {MIN_CREDIT_SCORE}"
            )

        # Check D/E ratio after loan
        new_liabilities = float(business.total_liabilities) + principal
        equity = float(business.total_assets) - float(business.total_liabilities)
        if equity > 0 and (new_liabilities / equity) > MAX_DEBT_TO_EQUITY_RATIO:
            raise ExcessiveDebtError()

        # Apply rate premium for borderline credit
        interest_rate = base_interest_rate
        if credit_score < PREMIUM_CREDIT_FLOOR:
            interest_rate += 2.0  # +2% premium for 500–599 score

        monthly_installment = self._calculate_installment(
            principal, interest_rate, term_months
        )

        loan = Loan(
            business_id=business.id,
            principal_amount=principal,
            interest_rate_pct=interest_rate,
            term_months=term_months,
            outstanding_balance=principal,
            monthly_installment=monthly_installment,
            status=LoanStatus.ACTIVE,
            approved_month=business.current_month,
        )
        db.session.add(loan)

        # Credit business cash immediately
        business.current_cash = float(business.current_cash) + principal
        business.total_liabilities = float(business.total_liabilities) + principal

        audit = AuditLog(
            user_id=business.owner_id,
            business_id=business.id,
            month_number=business.current_month,
            action=AuditAction.LOAN_APPROVED,
            payload={
                "principal": principal,
                "rate": interest_rate,
                "term": term_months,
                "credit_score": credit_score,
            },
        )
        db.session.add(audit)
        db.session.commit()
        return loan

    # ── Monthly repayment ─────────────────────────────────────────────────────

    def process_monthly_repayments(
        self, business: Business, month_number: int
    ) -> list[LoanRepayment]:
        """
        Process all active loan repayments for a business month.

        Called by the Celery task after the simulation cycle.
        Returns the list of LoanRepayment records created.
        """
        active_loans = db.session.execute(
            select(Loan).where(
                Loan.business_id == business.id,
                Loan.status == LoanStatus.ACTIVE,
            )
        ).scalars().all()

        repayments = []
        for loan in active_loans:
            repayment = self._process_single_repayment(
                loan, business, month_number
            )
            repayments.append(repayment)
            db.session.add(repayment)

        return repayments

    # ── Dashboard data ────────────────────────────────────────────────────────

    def get_active_loans(self, business_id: int) -> list[Loan]:
        return db.session.execute(
            select(Loan).where(
                Loan.business_id == business_id,
                Loan.status == LoanStatus.ACTIVE,
            ).order_by(Loan.created_at.asc())
        ).scalars().all()

    def get_loan_history(self, business_id: int) -> list[Loan]:
        return db.session.execute(
            select(Loan).where(
                Loan.business_id == business_id,
            ).order_by(Loan.created_at.desc())
        ).scalars().all()

    def get_repayment_schedule(self, loan: Loan) -> list[dict]:
        """
        Generate the full amortization schedule for display.
        Returns list of {month, principal, interest, balance} dicts.
        """
        schedule = []
        balance = float(loan.outstanding_balance)
        monthly_rate = float(loan.interest_rate_pct) / 12 / 100
        installment = float(loan.monthly_installment)

        for i in range(1, int(loan.term_months) + 1):
            interest_payment  = balance * monthly_rate
            principal_payment = installment - interest_payment
            balance = max(0.0, balance - principal_payment)
            schedule.append({
                "payment_number":  i,
                "principal":       round(principal_payment, 2),
                "interest":        round(interest_payment, 2),
                "total_payment":   round(installment, 2),
                "balance_after":   round(balance, 2),
            })
            if balance <= 0:
                break

        return schedule

    # ── Private helpers ───────────────────────────────────────────────────────

    def _calculate_installment(
        self, principal: float, annual_rate_pct: float, term_months: int
    ) -> float:
        """
        Standard amortization formula:
            M = P × [r(1+r)^n] / [(1+r)^n - 1]
        where r = monthly rate, n = term in months.
        """
        r = annual_rate_pct / 12 / 100
        n = term_months
        if r == 0:
            return principal / n
        installment = principal * (r * (1 + r) ** n) / ((1 + r) ** n - 1)
        return round(installment, 2)

    def _process_single_repayment(
        self, loan: Loan, business: Business, month_number: int
    ) -> LoanRepayment:
        """Process one month's repayment on a single loan."""
        monthly_rate      = float(loan.interest_rate_pct) / 12 / 100
        balance           = float(loan.outstanding_balance)
        installment       = float(loan.monthly_installment)

        interest_payment  = balance * monthly_rate
        principal_payment = installment - interest_payment
        principal_payment = min(principal_payment, balance)
        total_payment     = interest_payment + principal_payment

        was_missed = False

        # Check if business can afford the payment
        if float(business.current_cash) < total_payment:
            was_missed = True
            loan.missed_payments += 1
            total_payment     = 0
            interest_payment  = 0
            principal_payment = 0

            if loan.missed_payments >= MISSED_PAYMENT_LIMIT:
                loan.status = LoanStatus.DEFAULTED
                # Reputation hit handled by reputation engine next cycle
        else:
            # Deduct from cash
            business.current_cash = float(business.current_cash) - total_payment
            loan.outstanding_balance = max(0.0, balance - principal_payment)
            loan.total_interest_paid = float(loan.total_interest_paid) + interest_payment
            loan.total_principal_paid = float(loan.total_principal_paid) + principal_payment

            # Check if loan is fully paid
            if float(loan.outstanding_balance) <= 0.01:
                loan.status     = LoanStatus.PAID_OFF
                loan.paid_off_month = month_number

        new_balance = float(loan.outstanding_balance) if not was_missed else balance

        return LoanRepayment(
            loan_id=loan.id,
            month_number=month_number,
            principal_paid=round(principal_payment, 2),
            interest_paid=round(interest_payment, 2),
            extra_payment=0,
            total_paid=round(total_payment, 2),
            balance_after=round(new_balance, 2),
            was_missed=was_missed,
        )