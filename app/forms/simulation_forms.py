"""
app/forms/simulation_forms.py

WTForms for the monthly simulation decision submission.

Two forms:
  MonthlyDecisionForm  — the full decision form (all decisions)
  QuickDecisionForm    — the dashboard quick-entry (price, volume, marketing only)

Validation rules enforce business constraints at the form layer —
EngineError and domain exceptions catch anything that slips through
at the service layer.
"""

from __future__ import annotations
from flask_wtf import FlaskForm
from wtforms import (
    DecimalField, IntegerField, SelectField,
    TextAreaField, HiddenField, StringField,
)
from wtforms.validators import (
    DataRequired, NumberRange, Optional, Length
)


MARKETING_CHANNELS = [
    ("",              "— Select channel —"),
    ("social_media",  "Social Media (Facebook, Instagram, Twitter)"),
    ("traditional",   "Traditional (TV, Radio, Print)"),
    ("direct_sales",  "Direct Sales / Personal Selling"),
    ("outdoor",       "Outdoor (Billboards, Banners)"),
    ("promotions",    "Promotions & Discounts"),
]


class MonthlyDecisionForm(FlaskForm):
    """Full monthly decision form — all seven decision categories."""

    # ── Pricing ───────────────────────────────────────────────────────────────
    product_price = DecimalField(
        "Selling price per unit (₦)",
        places=2,
        validators=[
            DataRequired(message="You must set a selling price."),
            NumberRange(min=1, max=999_999, message="Price must be between ₦1 and ₦999,999."),
        ],
    )
    price_change_reason = StringField(
        "Reason for price change (optional)",
        validators=[Optional(), Length(max=255)],
    )

    # ── Production ────────────────────────────────────────────────────────────
    production_volume = IntegerField(
        "Units to produce this month",
        validators=[
            DataRequired(message="Enter the number of units to produce."),
            NumberRange(min=0, max=99_999, message="Production volume must be between 0 and 99,999."),
        ],
    )
    quality_investment = DecimalField(
        "Quality improvement investment (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=5_000_000, message="Quality investment cannot exceed ₦5,000,000."),
        ],
    )

    # ── Marketing ─────────────────────────────────────────────────────────────
    marketing_spend = DecimalField(
        "Marketing budget (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=10_000_000, message="Marketing spend cannot exceed ₦10,000,000."),
        ],
    )
    marketing_channel = SelectField(
        "Marketing channel",
        choices=MARKETING_CHANNELS,
        validators=[Optional()],
    )

    # ── HR ────────────────────────────────────────────────────────────────────
    employees_to_hire = IntegerField(
        "Employees to hire this month",
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=10, message="You can hire at most 10 employees per month."),
        ],
    )
    employees_to_fire = IntegerField(
        "Employees to let go this month",
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=50, message="Cannot let go more than 50 employees at once."),
        ],
    )
    salary_adjustment_pct = DecimalField(
        "Salary adjustment (%)",
        places=1,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=-25, max=50, message="Salary adjustment must be between -25% and +50%."),
        ],
    )
    training_spend = DecimalField(
        "Employee training investment (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=2_000_000, message="Training spend cannot exceed ₦2,000,000."),
        ],
    )

    # ── Finance ───────────────────────────────────────────────────────────────
    loan_application_amount = DecimalField(
        "Loan application amount (₦, leave blank if not applying)",
        places=2,
        validators=[
            Optional(),
            NumberRange(min=100_000, max=50_000_000,
                        message="Loan amount must be between ₦100,000 and ₦50,000,000."),
        ],
    )
    extra_loan_repayment = DecimalField(
        "Extra loan repayment this month (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=50_000_000, message="Extra repayment cannot be negative."),
        ],
    )

    # ── R&D / Expansion ───────────────────────────────────────────────────────
    rd_spend = DecimalField(
        "Research & development investment (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=5_000_000, message="R&D spend cannot exceed ₦5,000,000."),
        ],
    )
    expansion_investment = DecimalField(
        "Business expansion investment (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=20_000_000, message="Expansion investment cannot exceed ₦20,000,000."),
        ],
    )

    # ── Strategy note ─────────────────────────────────────────────────────────
    strategy_note = TextAreaField(
        "Strategic rationale (visible to your teacher)",
        validators=[Optional(), Length(max=1000)],
        render_kw={"rows": 3, "placeholder": "Explain your key decisions this month…"},
    )

    def validate(self, extra_validators=None):
        """Cross-field validation — checks that can't live on a single field."""
        if not super().validate(extra_validators):
            return False

        # Cannot hire AND fire in the same month
        hire = int(self.employees_to_hire.data or 0)
        fire = int(self.employees_to_fire.data or 0)
        if hire > 0 and fire > 0:
            self.employees_to_fire.errors.append(
                "You cannot hire and fire employees in the same month."
            )
            return False

        return True


class QuickDecisionForm(FlaskForm):
    """
    Minimal form for the dashboard quick-entry card.
    Only price, production, and marketing — links to full form for the rest.
    """
    product_price = DecimalField(
        "Price (₦)",
        places=2,
        validators=[
            DataRequired(),
            NumberRange(min=1, max=999_999),
        ],
    )
    production_volume = IntegerField(
        "Production units",
        validators=[
            DataRequired(),
            NumberRange(min=0, max=99_999),
        ],
    )
    marketing_spend = DecimalField(
        "Marketing (₦)",
        places=2,
        default=0,
        validators=[
            Optional(),
            NumberRange(min=0, max=10_000_000),
        ],
    )