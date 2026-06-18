"""
Competitor models.

Competitors are AI-controlled rivals that share the player's market.
Each business is assigned 2–4 competitors at game start, drawn from
a pool that matches their business_type.

Design notes:
- Competitor is NOT a user. It's a simulation entity that the
  competitor_engine drives every month.
- CompetitorStrategy holds the AI's decision weights — how aggressively
  it responds to price cuts, how much it invests in marketing, etc.
- CompetitorSnapshot captures the rival's visible state at month-end
  so players can track competitor performance over time on the
  Competitor Dashboard.
- aggression_level (1–5) drives how fast the rival responds to
  player actions. 5 = cutthroat, 1 = passive.
"""

from __future__ import annotations
import enum
from app.extensions import db
from app.models.base import TimestampMixin


class CompetitorPersonality(str, enum.Enum):
    AGGRESSIVE = "aggressive"    # always undercuts price, max marketing
    INNOVATIVE = "innovative"    # invests heavily in R&D and quality
    CONSERVATIVE = "conservative"  # stable prices, low risk
    OPPORTUNISTIC = "opportunistic"  # reacts to player weaknesses
    NICHE = "niche"              # targets a small segment, ignores broad market


class Competitor(TimestampMixin, db.Model):
    """An AI-controlled rival company."""

    __tablename__ = "competitors"

    __table_args__ = (
        db.Index("ix_competitors_business", "business_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(
        db.Integer,
        db.ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Identity
    name = db.Column(db.String(150), nullable=False)
    tagline = db.Column(db.String(255), nullable=True)
    personality = db.Column(
        db.Enum(CompetitorPersonality),
        nullable=False,
        default=CompetitorPersonality.CONSERVATIVE,
    )
    aggression_level = db.Column(db.Integer, nullable=False, default=3)  # 1–5

    # Live state (denormalized for fast competitor dashboard)
    current_price = db.Column(db.Numeric(12, 2), nullable=False)
    current_market_share_pct = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    current_reputation = db.Column(db.Numeric(5, 2), nullable=False, default=50)
    current_cash = db.Column(db.Numeric(15, 2), nullable=False, default=0)

    is_active = db.Column(db.Boolean, nullable=False, default=True)

    # Relationships
    business = db.relationship("Business", back_populates="competitors")
    strategies = db.relationship(
        "CompetitorStrategy",
        back_populates="competitor",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )
    snapshots = db.relationship(
        "CompetitorSnapshot",
        back_populates="competitor",
        lazy="dynamic",
        cascade="all, delete-orphan",
        order_by="CompetitorSnapshot.month_number",
    )

    def __repr__(self) -> str:
        return f"<Competitor id={self.id} name={self.name!r} personality={self.personality}>"


class CompetitorStrategy(TimestampMixin, db.Model):
    """
    Decision weight profile for a competitor's AI.

    The competitor_engine uses these weights to determine actions.
    Weights are 0.0–1.0 representing investment priority.
    """

    __tablename__ = "competitor_strategies"

    id = db.Column(db.Integer, primary_key=True)
    competitor_id = db.Column(
        db.Integer,
        db.ForeignKey("competitors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Decision weights (0.0 = ignore, 1.0 = max priority)
    price_competition_weight = db.Column(db.Numeric(4, 3), nullable=False, default=0.5)
    quality_investment_weight = db.Column(db.Numeric(4, 3), nullable=False, default=0.5)
    marketing_weight = db.Column(db.Numeric(4, 3), nullable=False, default=0.5)
    expansion_weight = db.Column(db.Numeric(4, 3), nullable=False, default=0.3)
    rd_weight = db.Column(db.Numeric(4, 3), nullable=False, default=0.3)

    # Reaction thresholds
    price_undercut_threshold_pct = db.Column(
        db.Numeric(5, 2), nullable=False, default=5.0
    )  # undercut player if price is >5% higher
    market_share_defend_threshold_pct = db.Column(
        db.Numeric(5, 2), nullable=False, default=10.0
    )  # increase aggression if losing >10% share

    effective_from_month = db.Column(db.Integer, nullable=False, default=1)

    # Relationship
    competitor = db.relationship("Competitor", back_populates="strategies")

    def __repr__(self) -> str:
        return f"<CompetitorStrategy competitor={self.competitor_id}>"


class CompetitorSnapshot(TimestampMixin, db.Model):
    """Monthly state capture for a competitor — visible to the player."""

    __tablename__ = "competitor_snapshots"

    __table_args__ = (
        db.UniqueConstraint(
            "competitor_id", "month_number", name="uq_snapshot_competitor_month"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    competitor_id = db.Column(
        db.Integer,
        db.ForeignKey("competitors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    month_number = db.Column(db.Integer, nullable=False)

    # Visible competitive intelligence
    price = db.Column(db.Numeric(12, 2), nullable=False)
    market_share_pct = db.Column(db.Numeric(6, 2), nullable=False)
    reputation = db.Column(db.Numeric(5, 2), nullable=False)
    estimated_revenue = db.Column(db.Numeric(15, 2), nullable=True)  # partially hidden
    units_sold = db.Column(db.Integer, nullable=True)
    marketing_intensity = db.Column(db.String(20), nullable=True)  # "low/medium/high"
    quality_tier = db.Column(db.Integer, nullable=True)  # 1–10

    # Relationship
    competitor = db.relationship("Competitor", back_populates="snapshots")

    def __repr__(self) -> str:
        return (
            f"<CompetitorSnapshot competitor={self.competitor_id} "
            f"month={self.month_number}>"
        )