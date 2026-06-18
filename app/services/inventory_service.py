"""
app/services/inventory_service.py

Inventory Service.

Manages products and per-month inventory records.

Called by:
  - business_service when founding a new business (create default product)
  - tasks.py before the simulation cycle (get opening stock)
  - tasks.py after the cycle (write Inventory row)
  - inventory blueprint for dashboard display
"""

from __future__ import annotations
from sqlalchemy import select
from app.extensions import db
from app.models.inventory import Product, Inventory
from app.models.simulation import SimulationMonth


class InventoryService:

    # ── Product management ────────────────────────────────────────────────────

    def create_default_product(
        self, business_id: int, business_type_name: str
    ) -> Product:
        """
        Create a default product when a business is founded.
        Product details are seeded from the business type.
        """
        defaults = _product_defaults(business_type_name)

        product = Product(
            business_id=business_id,
            name=defaults["name"],
            description=defaults["description"],
            selling_price=defaults["selling_price"],
            unit_cost=defaults["unit_cost"],
            quality_level=5,
            production_capacity=defaults["production_capacity"],
            is_active=True,
        )
        db.session.add(product)
        db.session.flush()
        return product

    def get_active_product(self, business_id: int) -> Product | None:
        return db.session.execute(
            select(Product).where(
                Product.business_id == business_id,
                Product.is_active == True,
            )
        ).scalar_one_or_none()

    def update_product_price(
        self, product: Product, new_price: float
    ) -> None:
        """Update selling price after player's decision is applied."""
        product.selling_price = new_price

    def update_quality_level(
        self, product: Product, quality_investment: float
    ) -> None:
        """
        Increase quality level based on cumulative investment.
        Each full ₦200k invested increases quality by 1 tier (max 10).
        """
        if quality_investment <= 0:
            return
        investment_units = int(quality_investment / 200_000)
        if investment_units > 0:
            product.quality_level = min(10, product.quality_level + investment_units)

    # ── Stock management ──────────────────────────────────────────────────────

    def get_opening_stock(
        self, business_id: int, current_month: int
    ) -> int:
        """
        Get the closing stock from the previous month to use as
        opening stock for the current month.
        Returns 0 for month 1.
        """
        if current_month <= 1:
            return 0

        prev_inventory = db.session.execute(
            select(Inventory)
            .join(SimulationMonth,
                  Inventory.simulation_month_id == SimulationMonth.id)
            .where(
                SimulationMonth.business_id == business_id,
                SimulationMonth.month_number == current_month - 1,
            )
        ).scalar_one_or_none()

        return prev_inventory.closing_stock if prev_inventory else 0

    def write_inventory_record(
        self,
        product_id: int,
        simulation_month_id: int,
        opening_stock: int,
        units_produced: int,
        units_sold: int,
        units_spoiled: int,
        closing_stock: int,
        demand_units: int,
        stockout_units: int,
    ) -> Inventory:
        """Write the monthly inventory record after the simulation cycle."""
        inv = Inventory(
            product_id=product_id,
            simulation_month_id=simulation_month_id,
            opening_stock=opening_stock,
            units_produced=units_produced,
            units_available=opening_stock + units_produced,
            units_sold=units_sold,
            units_spoiled=units_spoiled,
            closing_stock=closing_stock,
            demand_units=demand_units,
            stockout_units=stockout_units,
        )
        db.session.add(inv)
        return inv

    # ── Dashboard queries ─────────────────────────────────────────────────────

    def get_inventory_history(
        self, business_id: int, limit: int = 12
    ) -> list[Inventory]:
        """Last N months of inventory records for the dashboard chart."""
        return db.session.execute(
            select(Inventory)
            .join(SimulationMonth,
                  Inventory.simulation_month_id == SimulationMonth.id)
            .join(Product, Inventory.product_id == Product.id)
            .where(
                Product.business_id == business_id,
                Product.is_active == True,
            )
            .order_by(SimulationMonth.month_number.desc())
            .limit(limit)
        ).scalars().all()

    def get_current_stock(self, business_id: int) -> int:
        """Current closing stock from the most recent inventory record."""
        latest = db.session.execute(
            select(Inventory)
            .join(SimulationMonth,
                  Inventory.simulation_month_id == SimulationMonth.id)
            .join(Product, Inventory.product_id == Product.id)
            .where(
                Product.business_id == business_id,
                Product.is_active == True,
            )
            .order_by(SimulationMonth.month_number.desc())
            .limit(1)
        ).scalar_one_or_none()

        return latest.closing_stock if latest else 0


# ── Product defaults per business type ───────────────────────────────────────

def _product_defaults(business_type_name: str) -> dict:
    """Return default product settings based on industry type."""
    defaults_map = {
        "Consumer Electronics": {
            "name": "Electronic Device",
            "description": "Consumer electronics product",
            "selling_price": 25_000,
            "unit_cost": 12_000,
            "production_capacity": 500,
        },
        "Food & Beverage": {
            "name": "Food Product",
            "description": "Packaged food and beverage item",
            "selling_price": 2_500,
            "unit_cost": 1_000,
            "production_capacity": 2_000,
        },
        "Fashion & Clothing": {
            "name": "Clothing Item",
            "description": "Fashion and apparel product",
            "selling_price": 8_000,
            "unit_cost": 3_500,
            "production_capacity": 800,
        },
        "Tech Software": {
            "name": "Software Licence",
            "description": "Software product or digital service",
            "selling_price": 15_000,
            "unit_cost": 2_000,
            "production_capacity": 1_000,
        },
        "FMCG / Retail": {
            "name": "Consumer Product",
            "description": "Fast-moving consumer goods item",
            "selling_price": 3_500,
            "unit_cost": 1_500,
            "production_capacity": 2_500,
        },
        "Professional Services": {
            "name": "Service Package",
            "description": "Professional consultancy or service unit",
            "selling_price": 50_000,
            "unit_cost": 15_000,
            "production_capacity": 200,
        },
    }
    return defaults_map.get(business_type_name, {
        "name": "Product",
        "description": "Business product",
        "selling_price": 10_000,
        "unit_cost": 4_000,
        "production_capacity": 1_000,
    })