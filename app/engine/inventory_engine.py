"""
app/engine/inventory_engine.py

Inventory Engine — fifth in the simulation sequence.

Models the physical stock flow for the month:

  Opening stock  (carried from last month's closing)
  + Units produced  (player's production_volume decision, capacity-capped)
  = Units available
  - Units sold      (min of available and demand)
  - Units spoiled   (perishable stock beyond holding capacity)
  = Closing stock   (carried to next month)

Spoilage
--------
Not all businesses have perishable stock. The spoilage_rate is derived
from the business type. Retail consumer electronics = 0%, fresh food = 15%.
For simplicity in MVP, spoilage_rate is encoded per business_type as
a property on the BusinessType seed data. Here we use a default of 2%
to represent general obsolescence and damage.

Stockout
--------
A stockout occurs when demand_units > units_available.
The shortfall is stockout_units = demand_units - units_available.
Stockouts carry a reputation penalty applied by the reputation engine.

Production cost
---------------
production_cost = units_produced × unit_cost × event_cost_multiplier
"""

from __future__ import annotations
from app.engine import InventoryResult, EventModifiers, EngineError
from app.engine.orchestrator import BusinessState, DecisionState
from app.engine import DemandResult


# Default spoilage rate — overridden by business type in Phase 8
DEFAULT_SPOILAGE_RATE = 0.02      # 2% of closing stock spoils each month
MAX_STOCK_HOLDING     = 5         # max months of base demand worth holding
STOCKOUT_CARRY_RATIO  = 0.0       # unsatisfied demand doesn't carry forward (MVP)


class InventoryEngine:
    """
    Computes stock flow for the month.
    Runs fifth — after demand, before finance.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        demand_result: DemandResult,
        event_mods: EventModifiers = None,
        opening_stock: int = 0,
    ) -> InventoryResult:
        """
        Args:
            business:       business state snapshot
            decision:       player decisions (production_volume)
            demand_result:  output of DemandEngine
            event_mods:     optional — production_capacity_multiplier applied here
            opening_stock:  units carried from previous month (loaded by orchestrator)

        Returns:
            InventoryResult
        """
        self._validate(business, decision)

        event_mods = event_mods or EventModifiers()

        # ── 1. Production ─────────────────────────────────────────────────────
        # Player cannot produce more than capacity allows.
        # Events (power cuts, supplier delays) reduce capacity via multiplier.
        effective_capacity = int(
            business.production_capacity * event_mods.production_capacity_multiplier
        )
        units_produced = min(decision.production_volume, effective_capacity)
        units_produced = max(0, units_produced)

        # ── 2. Availability ───────────────────────────────────────────────────
        units_available = opening_stock + units_produced

        # ── 3. Sales ──────────────────────────────────────────────────────────
        demand = demand_result.demand_units
        units_sold = min(units_available, demand)

        # ── 4. Stockout check ─────────────────────────────────────────────────
        stockout_units  = max(0, demand - units_sold)
        stockout_occurred = stockout_units > 0

        # ── 5. Spoilage ───────────────────────────────────────────────────────
        # Applied to remaining stock after sales.
        remaining_before_spoilage = units_available - units_sold
        units_spoiled = int(remaining_before_spoilage * DEFAULT_SPOILAGE_RATE)

        # Hard cap: never hold more than MAX_STOCK_HOLDING months of base demand
        max_holdable = business.base_demand_units * MAX_STOCK_HOLDING
        closing_stock = min(
            remaining_before_spoilage - units_spoiled,
            max_holdable,
        )
        closing_stock = max(0, closing_stock)

        # ── 6. Production cost ────────────────────────────────────────────────
        # Cost multiplier from events raises input costs (e.g. supplier shortage)
        production_cost = (
            units_produced
            * business.unit_cost
            * event_mods.cost_multiplier
        )

        return InventoryResult(
            opening_stock=opening_stock,
            units_produced=units_produced,
            units_available=units_available,
            units_sold=units_sold,
            units_spoiled=units_spoiled,
            closing_stock=closing_stock,
            stockout_units=stockout_units,
            stockout_occurred=stockout_occurred,
            production_cost=round(production_cost, 2),
        )

    # ── Private ───────────────────────────────────────────────────────────────

    def _validate(
        self, business: BusinessState, decision: DecisionState
    ) -> None:
        if decision.production_volume < 0:
            raise EngineError(
                f"production_volume cannot be negative: {decision.production_volume}"
            )
        if business.production_capacity <= 0:
            raise EngineError(
                f"production_capacity must be positive: {business.production_capacity}"
            )
        if business.unit_cost < 0:
            raise EngineError(
                f"unit_cost cannot be negative: {business.unit_cost}"
            )