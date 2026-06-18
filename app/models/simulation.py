"""
Simulation models — the monthly cycle spine.

These four tables together record everything that happens in a single
simulation month for a business:

  SimulationMonth  — the container: "Business 42, month 7 exists"
  MonthlyDecision  — what the player chose before the cycle ran
  MonthlyResult    — what the simulation computed after the cycle ran
  MarketCondition  — global economy state for that month (shared across all businesses)
  Event            — random events that fired for this business this month

Design notes:
- SimulationMonth.status tracks whether the player has submitted decisions
  and whether the simulation has completed for that month.
- MonthlyDecision stores the raw player inputs before the engine runs.
  This is the teacher's primary audit surface.
- MonthlyResult stores the computed outputs. Both are kept separate so
  teachers can compare "what they decided" vs "what happened."
- MarketCondition is business-agnostic — one row per month number, shared
  by all businesses. Inflation at month 7 is the same for everyone.
- Events are per-business and link back to SimulationMonth for full context.
"""

from __future__ import annotations
import enum
from app.extensions import db
from app.models.base import TimestampMixin


class SimulationStatus(str, enum.Enum):
    PENDING = "pending"          # month created, player hasn't submitted yet
    DECISIONS_SUBMITTED = "decisions_submitted"  # waiting for engine to run
    PROCESSING = "processing"    # Celery worker is running the cycle
    COMPLETED = "completed"      # engine finished, results written
    FAILED = "failed"            # engine error — logged for debugging


class EventCategory(str, enum.Enum):
    ECONOMIC = "economic"
    MARKET = "market"
    OPERATIONAL = "operational"
    REGULATORY = "regulatory"
    NATURAL = "natural"
    COMPETITIVE = "competitive"
    TECHNOLOGICAL = "technological"


class EventSeverity(str, enum.Enum):
    MINOR = "minor"
    MODERATE = "moderate"
    MAJOR = "major"
    CRITICAL = "critical"


class SimulationMonth(TimestampMixin, db.Model):
    """One row per business per month — the atomic unit of the game."""

    __tablename__ = "simulation_months"

    __table_args__ = (
        db.UniqueConstraint(
            "business_id", "month_number", name="uq_business_month"
        ),
        db.Index("ix_simmonth_business_status", "business_id", "status"),
    )

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(
        db.Integer,
        db.ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    month_number = db.Column(db.Integer, nullable=False)
    status = db.Column(
        db.Enum(SimulationStatus),
        nullable=False,
        default=SimulationStatus.PENDING,
        index=True,
    )
    celery_task_id = db.Column(db.String(255), nullable=True)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)

    # Relationships
    business = db.relationship("Business", back_populates="simulation_months")
    decision = db.relationship(
        "MonthlyDecision",
        back_populates="simulation_month",
        uselist=False,
        cascade="all, delete-orphan",
    )
    result = db.relationship(
        "MonthlyResult",
        back_populates="simulation_month",
        uselist=False,
        cascade="all, delete-orphan",
    )
    events = db.relationship(
        "Event",
        back_populates="simulation_month",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return (
            f"<SimulationMonth business={self.business_id} "
            f"month={self.month_number} status={self.status}>"
        )


class MonthlyDecision(TimestampMixin, db.Model):
    """Player decisions submitted before the simulation cycle runs."""

    __tablename__ = "monthly_decisions"

    id = db.Column(db.Integer, primary_key=True)
    simulation_month_id = db.Column(
        db.Integer,
        db.ForeignKey("simulation_months.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    # Pricing decisions
    product_price = db.Column(db.Numeric(12, 2), nullable=True)
    price_change_reason = db.Column(db.String(255), nullable=True)

    # Production decisions
    production_volume = db.Column(db.Integer, nullable=True)
    quality_investment = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    # Marketing decisions
    marketing_spend = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    marketing_channel = db.Column(db.String(50), nullable=True)

    # HR decisions
    employees_to_hire = db.Column(db.Integer, nullable=False, default=0)
    employees_to_fire = db.Column(db.Integer, nullable=False, default=0)
    salary_adjustment_pct = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    training_spend = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    # Financial decisions
    loan_application_amount = db.Column(db.Numeric(15, 2), nullable=True)
    extra_loan_repayment = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    # R&D / expansion decisions
    rd_spend = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    expansion_investment = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    # Strategic note (for teacher review)
    strategy_note = db.Column(db.Text, nullable=True)

    # Relationship
    simulation_month = db.relationship(
        "SimulationMonth", back_populates="decision"
    )

    def __repr__(self) -> str:
        return f"<MonthlyDecision sim_month={self.simulation_month_id}>"


class MonthlyResult(TimestampMixin, db.Model):
    """
    Computed outcomes written by the simulation engine after the cycle runs.

    All monetary values are stored as Numeric(15,2) — no rounding errors.
    All percentages are stored as 0–100 Numeric(6,2).
    """

    __tablename__ = "monthly_results"

    id = db.Column(db.Integer, primary_key=True)
    simulation_month_id = db.Column(
        db.Integer,
        db.ForeignKey("simulation_months.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    # Revenue & cost breakdown
    units_sold = db.Column(db.Integer, nullable=False, default=0)
    revenue = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    cogs = db.Column(db.Numeric(15, 2), nullable=False, default=0)  # cost of goods sold
    gross_profit = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    # Operating expenses
    salary_expense = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    marketing_expense = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    rent_expense = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    utilities_expense = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    loan_interest_expense = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    other_expenses = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_expenses = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    # Profitability
    operating_profit = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    net_profit = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    profit_margin_pct = db.Column(db.Numeric(6, 2), nullable=False, default=0)

    # Balance sheet snapshot
    cash_end = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_assets_end = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_liabilities_end = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    net_worth_end = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    # Market metrics
    market_share_pct = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    customer_satisfaction = db.Column(db.Numeric(5, 2), nullable=False, default=50)
    reputation_score_end = db.Column(db.Numeric(5, 2), nullable=False, default=50)

    # Simulation engine metadata
    demand_units_generated = db.Column(db.Integer, nullable=False, default=0)
    stockout_occurred = db.Column(db.Boolean, nullable=False, default=False)
    engine_version = db.Column(db.String(20), nullable=False, default="1.0.0")

    # Relationship
    simulation_month = db.relationship(
        "SimulationMonth", back_populates="result"
    )

    def __repr__(self) -> str:
        return (
            f"<MonthlyResult sim_month={self.simulation_month_id} "
            f"net_profit={self.net_profit}>"
        )


class MarketCondition(TimestampMixin, db.Model):
    """
    Global economy state for a given month number.
    One row per month — shared across all businesses.

    The economy_engine writes this before individual business cycles run.
    It represents the macro-environment every business operates in that month.
    """

    __tablename__ = "market_conditions"

    __table_args__ = (
        db.UniqueConstraint("month_number", name="uq_market_month"),
    )

    id = db.Column(db.Integer, primary_key=True)
    month_number = db.Column(db.Integer, nullable=False, unique=True, index=True)

    # Macro indicators (as percentage changes)
    gdp_growth_pct = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    inflation_rate_pct = db.Column(db.Numeric(5, 2), nullable=False, default=2.5)
    unemployment_rate_pct = db.Column(db.Numeric(5, 2), nullable=False, default=5.0)
    consumer_confidence_idx = db.Column(
        db.Numeric(6, 2), nullable=False, default=100.0
    )  # 100 = neutral

    # Interest rates
    base_interest_rate_pct = db.Column(db.Numeric(5, 2), nullable=False, default=5.0)

    # Seasonal multipliers (applied to demand)
    demand_multiplier = db.Column(db.Numeric(5, 3), nullable=False, default=1.000)
    cost_multiplier = db.Column(db.Numeric(5, 3), nullable=False, default=1.000)

    # Narrative for the news feed
    headline = db.Column(db.String(255), nullable=True)
    summary = db.Column(db.Text, nullable=True)

    def __repr__(self) -> str:
        return f"<MarketCondition month={self.month_number} inflation={self.inflation_rate_pct}>"


class Event(TimestampMixin, db.Model):
    """
    Random events that fire for a specific business in a specific month.

    Events modify simulation inputs mid-cycle — a factory fire reduces
    production capacity, a viral moment boosts marketing effectiveness.
    The effect_json stores the specific multipliers applied.
    """

    __tablename__ = "events"

    __table_args__ = (
        db.Index("ix_events_business_month", "simulation_month_id", "category"),
    )

    id = db.Column(db.Integer, primary_key=True)
    simulation_month_id = db.Column(
        db.Integer,
        db.ForeignKey("simulation_months.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.Enum(EventCategory), nullable=False, index=True)
    severity = db.Column(db.Enum(EventSeverity), nullable=False)
    is_positive = db.Column(db.Boolean, nullable=False)

    # JSON blob storing the actual numerical effects applied by the engine
    # e.g. {"revenue_multiplier": 0.75, "reputation_delta": -8}
    effect_json = db.Column(db.JSON, nullable=False, default=dict)

    # Whether the player was notified about this event
    notification_sent = db.Column(db.Boolean, nullable=False, default=False)

    # Relationship
    simulation_month = db.relationship("SimulationMonth", back_populates="events")

    def __repr__(self) -> str:
        return f"<Event id={self.id} title={self.title!r} severity={self.severity}>"