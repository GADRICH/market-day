"""
Loan and LoanRepayment models.

Loans are a core financial mechanic — players borrow capital to invest
in growth. The finance_engine calculates monthly interest and schedules
mandatory repayments.

Design notes:
- interest_rate_pct is locked at the time the loan is approved.
  It's based on MarketCondition.base_interest_rate_pct plus a
  risk premium derived from the business's credit_score.
- term_months determines the amortization schedule.
- credit_score (300–850) is a derived metric updated monthly by
  the finance_engine, affecting future loan eligibility and rates.
- LoanRepayment records every payment — mandatory monthly installments
  plus any extra_repayment the player decides to make.
"""

from __future__ import annotations
import enum
from app.extensions import db
from app.models.base import TimestampMixin


class LoanStatus(str, enum.Enum):
    PENDING = "pending"      # applied, awaiting approval
    ACTIVE = "active"        # approved, repayments ongoing
    PAID_OFF = "paid_off"    # fully repaid
    DEFAULTED = "defaulted"  # missed 3+ payments — triggers reputation damage


class Loan(TimestampMixin, db.Model):
    """A debt instrument taken by a business."""

    __tablename__ = "loans"

    __table_args__ = (
        db.Index("ix_loans_business_status", "business_id", "status"),
        db.CheckConstraint("principal_amount > 0", name="ck_loan_positive"),
        db.CheckConstraint(
            "interest_rate_pct >= 0 AND interest_rate_pct <= 100",
            name="ck_interest_range",
        ),
        db.CheckConstraint("term_months > 0", name="ck_term_positive"),
    )

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(
        db.Integer,
        db.ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    principal_amount = db.Column(db.Numeric(15, 2), nullable=False)
    interest_rate_pct = db.Column(db.Numeric(5, 2), nullable=False)
    term_months = db.Column(db.Integer, nullable=False)

    # Running balance (updated monthly by finance_engine)
    outstanding_balance = db.Column(db.Numeric(15, 2), nullable=False)
    total_interest_paid = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_principal_paid = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    # Monthly installment (calculated at approval time)
    monthly_installment = db.Column(db.Numeric(12, 2), nullable=False)

    # Lifecycle
    status = db.Column(
        db.Enum(LoanStatus),
        nullable=False,
        default=LoanStatus.PENDING,
        index=True,
    )
    approved_month = db.Column(db.Integer, nullable=True)
    paid_off_month = db.Column(db.Integer, nullable=True)
    missed_payments = db.Column(db.Integer, nullable=False, default=0)

    # Relationships
    business = db.relationship("Business", back_populates="loans")
    repayments = db.relationship(
        "LoanRepayment",
        back_populates="loan",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return (
            f"<Loan id={self.id} business={self.business_id} "
            f"principal={self.principal_amount} status={self.status}>"
        )


class LoanRepayment(TimestampMixin, db.Model):
    """One repayment record per month per active loan."""

    __tablename__ = "loan_repayments"

    __table_args__ = (
        db.UniqueConstraint("loan_id", "month_number", name="uq_repayment_loan_month"),
    )

    id = db.Column(db.Integer, primary_key=True)
    loan_id = db.Column(
        db.Integer,
        db.ForeignKey("loans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    month_number = db.Column(db.Integer, nullable=False)

    # Payment breakdown
    principal_paid = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    interest_paid = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    extra_payment = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    total_paid = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    balance_after = db.Column(db.Numeric(15, 2), nullable=False)
    was_missed = db.Column(db.Boolean, nullable=False, default=False)

    # Relationship
    loan = db.relationship("Loan", back_populates="repayments")

    def __repr__(self) -> str:
        return (
            f"<LoanRepayment loan={self.loan_id} month={self.month_number} "
            f"total={self.total_paid}>"
        )