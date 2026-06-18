"""
Business and BusinessType models.

Business is the central entity of the simulation — everything else
hangs off it. One user owns one active business at a time (they can
have retired/bankrupt businesses in history).

BusinessType is seed data that defines the industry category, starting
capital range, and difficulty modifiers for each type of company.

Design notes:
- current_cash is denormalized here for fast dashboard reads. The
  finance engine updates it at the end of every simulation month.
  The source of truth is always monthly_results, but this column
  saves an expensive aggregate query on every page load.
- net_worth is similarly denormalized: assets minus liabilities.
- reputation_score is 0–100, updated each month by reputation_engine.
- is_bankrupt triggers a game-over state when cash < 0 for 2+ months.
"""

from __future__ import annotations
import enum
from app.extensions import db
from app.models.base import TimestampMixin


class BusinessStatus(str, enum.Enum):
    ACTIVE = "active"
    BANKRUPT = "bankrupt"
    RETIRED = "retired"   # player chose to end the game


class BusinessType(TimestampMixin, db.Model):
    """Seed table — defines the industry categories available at startup."""

    __tablename__ = "business_types"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.Text, nullable=True)
    icon = db.Column(db.String(50), nullable=True)  # Tabler icon name

    # Starting conditions
    min_starting_capital = db.Column(db.Numeric(15, 2), nullable=False)
    max_starting_capital = db.Column(db.Numeric(15, 2), nullable=False)
    difficulty_multiplier = db.Column(
        db.Numeric(4, 2), nullable=False, default=1.0
    )  # >1 = harder, <1 = easier

    # Market characteristics
    base_demand_units = db.Column(db.Integer, nullable=False, default=1000)
    price_elasticity = db.Column(
        db.Numeric(4, 2), nullable=False, default=1.5
    )  # demand sensitivity to price changes
    seasonality_factor = db.Column(
        db.Numeric(4, 2), nullable=False, default=1.0
    )  # 1.0 = no seasonality

    # Relationships
    businesses = db.relationship("Business", back_populates="business_type")

    def __repr__(self) -> str:
        return f"<BusinessType id={self.id} name={self.name!r}>"


class Business(TimestampMixin, db.Model):
    """The player's company — spine of the entire simulation."""

    __tablename__ = "businesses"

    __table_args__ = (
        db.Index("ix_businesses_owner_status", "owner_id", "status"),
        db.CheckConstraint("current_cash >= -999999999", name="ck_cash_floor"),
        db.CheckConstraint(
            "reputation_score >= 0 AND reputation_score <= 100",
            name="ck_reputation_range",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    business_type_id = db.Column(
        db.Integer, db.ForeignKey("business_types.id"), nullable=False
    )

    # Identity
    name = db.Column(db.String(150), nullable=False)
    tagline = db.Column(db.String(255), nullable=True)
    logo_url = db.Column(db.String(512), nullable=True)
    founded_month = db.Column(db.Integer, nullable=False, default=1)

    # Live financial state (denormalized — updated by finance_engine each month)
    current_cash = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    net_worth = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_assets = db.Column(db.Numeric(15, 2), nullable=False, default=0)
    total_liabilities = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    # Live operational state (denormalized)
    reputation_score = db.Column(db.Numeric(5, 2), nullable=False, default=50.0)
    market_share_pct = db.Column(db.Numeric(5, 2), nullable=False, default=0.0)
    employee_count = db.Column(db.Integer, nullable=False, default=0)
    current_month = db.Column(db.Integer, nullable=False, default=1)

    # Status
    status = db.Column(
        db.Enum(BusinessStatus),
        nullable=False,
        default=BusinessStatus.ACTIVE,
        index=True,
    )
    bankruptcy_month = db.Column(db.Integer, nullable=True)
    consecutive_loss_months = db.Column(db.Integer, nullable=False, default=0)

    # Relationships
    owner = db.relationship("User", back_populates="businesses")
    business_type = db.relationship("BusinessType", back_populates="businesses")
    simulation_months = db.relationship(
        "SimulationMonth",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
        order_by="SimulationMonth.month_number",
    )
    employees = db.relationship(
        "Employee",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    products = db.relationship(
        "Product",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    loans = db.relationship(
        "Loan",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    competitors = db.relationship(
        "Competitor",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    financial_reports = db.relationship(
        "FinancialReport",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    reputation_history = db.relationship(
        "ReputationHistory",
        back_populates="business",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    @property
    def is_active(self) -> bool:
        return self.status == BusinessStatus.ACTIVE

    @property
    def is_bankrupt(self) -> bool:
        return self.status == BusinessStatus.BANKRUPT

    def __repr__(self) -> str:
        return f"<Business id={self.id} name={self.name!r} status={self.status}>"