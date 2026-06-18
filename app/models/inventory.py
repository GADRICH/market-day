"""
Product and Inventory models.

Product is what the business sells. Inventory tracks stock levels
per product per simulation month.

Design notes:
- A business can have multiple products in later milestones.
  MVP starts with one product per business.
- unit_cost is the production cost — used by the finance engine to
  calculate COGS.
- quality_level (1–10) is a decision variable. Higher quality raises
  reputation but increases unit_cost.
- Inventory.units_available is set at the start of the month after
  production runs. units_sold is written at month-end by the engine.
- stockout_units records how much demand went unfulfilled — an
  important metric for teachers evaluating student supply chain decisions.
"""

from __future__ import annotations
from app.extensions import db
from app.models.base import TimestampMixin


class Product(TimestampMixin, db.Model):
    """A product that a business produces and sells."""

    __tablename__ = "products"

    __table_args__ = (
        db.Index("ix_products_business_active", "business_id", "is_active"),
        db.CheckConstraint(
            "quality_level >= 1 AND quality_level <= 10",
            name="ck_quality_range",
        ),
        db.CheckConstraint("selling_price > 0", name="ck_price_positive"),
        db.CheckConstraint("unit_cost >= 0", name="ck_cost_nonnegative"),
    )

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(
        db.Integer,
        db.ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text, nullable=True)

    # Pricing and costs (updated monthly via player decisions)
    selling_price = db.Column(db.Numeric(12, 2), nullable=False)
    unit_cost = db.Column(db.Numeric(12, 2), nullable=False)

    # Quality (1 = basic, 10 = luxury)
    quality_level = db.Column(db.Integer, nullable=False, default=5)

    # Production
    production_capacity = db.Column(db.Integer, nullable=False, default=500)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    # Relationships
    business = db.relationship("Business", back_populates="products")
    inventory_records = db.relationship(
        "Inventory",
        back_populates="product",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    @property
    def gross_margin_pct(self) -> float:
        """Quick gross margin — price minus cost over price."""
        if self.selling_price == 0:
            return 0.0
        return float((self.selling_price - self.unit_cost) / self.selling_price * 100)

    def __repr__(self) -> str:
        return f"<Product id={self.id} name={self.name!r} price={self.selling_price}>"


class Inventory(TimestampMixin, db.Model):
    """Stock level snapshot for a product at a specific simulation month."""

    __tablename__ = "inventory"

    __table_args__ = (
        db.UniqueConstraint(
            "product_id", "simulation_month_id", name="uq_inventory_product_month"
        ),
        db.Index("ix_inventory_product_month", "product_id", "simulation_month_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    simulation_month_id = db.Column(
        db.Integer,
        db.ForeignKey("simulation_months.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Stock flow for the month
    opening_stock = db.Column(db.Integer, nullable=False, default=0)
    units_produced = db.Column(db.Integer, nullable=False, default=0)
    units_available = db.Column(db.Integer, nullable=False, default=0)
    units_sold = db.Column(db.Integer, nullable=False, default=0)
    units_spoiled = db.Column(db.Integer, nullable=False, default=0)
    closing_stock = db.Column(db.Integer, nullable=False, default=0)

    # Demand vs supply
    demand_units = db.Column(db.Integer, nullable=False, default=0)
    stockout_units = db.Column(db.Integer, nullable=False, default=0)

    # Relationships
    product = db.relationship("Product", back_populates="inventory_records")

    def __repr__(self) -> str:
        return (
            f"<Inventory product={self.product_id} "
            f"month={self.simulation_month_id} sold={self.units_sold}>"
        )