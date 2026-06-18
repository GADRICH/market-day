"""
app/engine/__init__.py

Shared types used across all simulation engines.
Every engine imports its input types from app.engine.orchestrator
and its result types from here.

Design rule: result dataclasses are flat — no nested objects.
The orchestrator unpacks them directly onto the EngineResult.
"""

from __future__ import annotations
from dataclasses import dataclass, field


class EngineError(Exception):
    """Raised when an engine receives invalid or inconsistent inputs."""
    pass


# ── Economy engine result ─────────────────────────────────────────────────────

@dataclass
class EconomyModifiers:
    """
    Output of EconomyEngine.compute().
    Multipliers applied to demand and cost calculations by downstream engines.
    All multipliers are relative to 1.0 (neutral).
    """
    demand_multiplier: float = 1.0    # GDP + consumer confidence effect on demand
    cost_multiplier: float = 1.0      # Inflation effect on operating costs
    interest_premium: float = 0.0     # Additional risk premium on loans this month
    wage_pressure: float = 0.0        # Labour market tightness — affects salary costs


# ── Event engine result ───────────────────────────────────────────────────────

@dataclass
class EventModifiers:
    """
    Aggregate effect of all events fired this month.
    Applied on top of economy modifiers.
    """
    revenue_multiplier: float = 1.0
    cost_multiplier: float = 1.0
    demand_multiplier: float = 1.0
    reputation_delta: float = 0.0
    morale_delta: float = 0.0
    production_capacity_multiplier: float = 1.0


# ── Employee engine result ────────────────────────────────────────────────────

@dataclass
class EmployeeResult:
    hired: int = 0
    fired: int = 0
    resigned: int = 0
    total_count: int = 0
    average_morale: float = 70.0
    average_productivity: float = 70.0
    salary_expense: float = 0.0
    training_expense: float = 0.0
    productivity_multiplier: float = 1.0   # feeds into demand engine


# ── Demand engine result ──────────────────────────────────────────────────────

@dataclass
class DemandResult:
    demand_units: int = 0
    price_elasticity_factor: float = 1.0
    marketing_boost: float = 0.0
    quality_boost: float = 0.0
    reputation_boost: float = 0.0
    seasonal_multiplier: float = 1.0


# ── Inventory engine result ───────────────────────────────────────────────────

@dataclass
class InventoryResult:
    opening_stock: int = 0
    units_produced: int = 0
    units_available: int = 0
    units_sold: int = 0
    units_spoiled: int = 0
    closing_stock: int = 0
    stockout_units: int = 0
    stockout_occurred: bool = False
    production_cost: float = 0.0


# ── Finance engine result ─────────────────────────────────────────────────────

@dataclass
class FinanceResult:
    rent_expense: float = 0.0
    utilities_expense: float = 0.0
    loan_interest_expense: float = 0.0
    other_expenses: float = 0.0
    cash_end: float = 0.0
    total_assets_end: float = 0.0
    total_liabilities_end: float = 0.0


# ── Marketing engine result ───────────────────────────────────────────────────

@dataclass
class MarketingResult:
    awareness_gained: float = 0.0     # 0–100 awareness score delta
    effectiveness_multiplier: float = 1.0
    channel_bonus: float = 0.0


# ── Reputation engine result ──────────────────────────────────────────────────

@dataclass
class ReputationResult:
    score: float = 50.0
    delta: float = 0.0
    quality_contribution: float = 0.0
    service_contribution: float = 0.0
    event_contribution: float = 0.0
    decay_amount: float = 0.0
    customer_satisfaction: float = 50.0


# ── Competitor engine result ──────────────────────────────────────────────────

@dataclass
class CompetitorResult:
    player_market_share_pct: float = 0.0
    total_market_units: int = 0
    competitor_actions: list[dict] = field(default_factory=list)