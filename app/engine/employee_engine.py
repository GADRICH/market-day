"""
app/engine/employee_engine.py

Employee Engine — third in the simulation sequence.

Models:
  1. Headcount changes (hire/fire/resign)
  2. Morale score update
  3. Productivity score update
  4. Salary expense computation
  5. Productivity multiplier fed into the demand engine

Formulas
--------
Morale delta:
    morale_delta = (salary_vs_market * 20)      # -10 to +10
                 + (training_spend_factor * 5)   # 0 to +5
                 + event_morale_delta            # from fired events
                 - natural_decay                 # -2 base per month
                 Clamped to [0, 100]

salary_vs_market:
    Market salary is estimated as:
        base_salary × (1 + inflation_adjustment)
    Ratio = employee_salary / market_salary
    If ratio < 0.9 → morale penalty
    If ratio > 1.1 → morale bonus

Productivity:
    productivity = base_productivity
                 × morale_multiplier
                 × training_multiplier
                 × experience_factor
    morale_multiplier = 0.7 + (morale / 100) * 0.6   # 0.7 at 0 morale, 1.3 at 100

Resignation probability:
    p(resign) = max(0, (40 - morale) / 100)
    Applied individually — low morale employees may resign each month.

Productivity multiplier (fed to demand engine):
    avg_productivity / 70.0    # normalized to 1.0 at baseline of 70
"""

from __future__ import annotations
import math
import random
from app.engine import EmployeeResult, EventModifiers, EngineError
from app.engine.orchestrator import BusinessState, DecisionState


# Tuning constants
NATURAL_MORALE_DECAY      = 2.0    # morale lost per month without intervention
SALARY_MORALE_WEIGHT      = 20.0   # max morale swing from salary alignment
TRAINING_MORALE_WEIGHT    = 5.0    # max morale gain from training spend
TRAINING_SPEND_SATURATION = 100_000 # spend beyond this has diminishing returns
PRODUCTIVITY_BASELINE     = 70.0
MAX_HIRE_PER_MONTH        = 10     # hard cap — can't hire more than 10 at once
BASE_SALARY               = 80_000 # ₦80k base monthly salary per employee
RESIGNATION_MORALE_FLOOR  = 40.0   # below this, employees may resign


class EmployeeEngine:
    """
    Computes headcount changes, morale, productivity, and salary expense.
    Runs third in the cycle — before demand.
    """

    def compute(
        self,
        business: BusinessState,
        decision: DecisionState,
        event_mods: EventModifiers,
    ) -> EmployeeResult:
        """
        Args:
            business:   current business state snapshot
            decision:   player's HR decisions for the month
            event_mods: aggregate event modifiers (carries morale_delta)

        Returns:
            EmployeeResult
        """
        self._validate(decision)

        # ── 1. Headcount changes ──────────────────────────────────────────────
        hires  = min(decision.employees_to_hire, MAX_HIRE_PER_MONTH)
        fires  = min(decision.employees_to_fire, business.employee_count)
        count_after_decisions = business.employee_count + hires - fires

        # ── 2. Resignations ───────────────────────────────────────────────────
        # Estimated current morale before this month's adjustments
        # In a real run the orchestrator would pass actual morale per employee.
        # Here we work from the aggregate business.reputation_score as a proxy
        # for workforce sentiment until the HR detail tables are loaded.
        estimated_morale = min(100.0, max(0.0,
            (business.reputation_score * 0.5)       # company rep correlates with morale
            + 50.0                                   # offset to centre around 70
            + event_mods.morale_delta                # this month's event impact
        ))
        resignations = self._compute_resignations(
            count_after_decisions, estimated_morale
        )
        total_count = max(0, count_after_decisions - resignations)

        # ── 3. Morale score ───────────────────────────────────────────────────
        morale = self._compute_morale(
            base_morale=estimated_morale,
            current_salary=BASE_SALARY,  # simplified — full HR detail in milestone 7
            salary_adjustment_pct=decision.salary_adjustment_pct,
            training_spend=decision.training_spend,
            event_morale_delta=event_mods.morale_delta,
        )

        # ── 4. Productivity ───────────────────────────────────────────────────
        productivity = self._compute_productivity(
            morale=morale,
            training_spend=decision.training_spend,
            fires=fires,
        )

        # ── 5. Salary expense ─────────────────────────────────────────────────
        salary_per_employee = BASE_SALARY * (
            1.0 + decision.salary_adjustment_pct / 100.0
        )
        salary_expense = total_count * salary_per_employee
        training_expense = float(decision.training_spend)

        # ── 6. Productivity multiplier ────────────────────────────────────────
        # Normalised to 1.0 at baseline productivity of 70
        productivity_multiplier = productivity / PRODUCTIVITY_BASELINE

        return EmployeeResult(
            hired=hires,
            fired=fires,
            resigned=resignations,
            total_count=total_count,
            average_morale=round(morale, 2),
            average_productivity=round(productivity, 2),
            salary_expense=round(salary_expense, 2),
            training_expense=round(training_expense, 2),
            productivity_multiplier=round(productivity_multiplier, 4),
        )

    # ── Private methods ───────────────────────────────────────────────────────

    def _validate(self, decision: DecisionState) -> None:
        if decision.employees_to_hire < 0:
            raise EngineError("employees_to_hire cannot be negative")
        if decision.employees_to_fire < 0:
            raise EngineError("employees_to_fire cannot be negative")
        if decision.salary_adjustment_pct < -50 or decision.salary_adjustment_pct > 100:
            raise EngineError(
                f"salary_adjustment_pct out of range: {decision.salary_adjustment_pct}"
            )

    def _compute_resignations(self, count: int, morale: float) -> int:
        """
        Stochastic resignations — each employee below the morale floor
        has a probability of leaving.
        p(resign) = max(0, (RESIGNATION_MORALE_FLOOR - morale) / 100)
        """
        if morale >= RESIGNATION_MORALE_FLOOR or count == 0:
            return 0
        p_resign = (RESIGNATION_MORALE_FLOOR - morale) / 100.0
        resignations = 0
        for _ in range(count):
            if random.random() < p_resign:
                resignations += 1
        return resignations

    def _compute_morale(
        self,
        base_morale: float,
        current_salary: float,
        salary_adjustment_pct: float,
        training_spend: float,
        event_morale_delta: float,
    ) -> float:
        """
        Morale calculation.
        Natural decay every month unless offset by positive factors.
        """
        morale = base_morale

        # Natural decay — morale erodes without active management
        morale -= NATURAL_MORALE_DECAY

        # Salary effect — how does the new salary compare to market?
        new_salary = current_salary * (1.0 + salary_adjustment_pct / 100.0)
        market_salary = current_salary  # simplified; full model uses market data
        salary_ratio = new_salary / market_salary if market_salary > 0 else 1.0
        # Ratio < 0.9 → penalty, ratio > 1.1 → bonus, centred at 1.0
        salary_morale_delta = (salary_ratio - 1.0) * SALARY_MORALE_WEIGHT
        morale += max(-10.0, min(10.0, salary_morale_delta))

        # Training investment effect — diminishing returns via log scaling
        if training_spend > 0:
            training_factor = math.log(1 + training_spend / TRAINING_SPEND_SATURATION)
            morale += min(TRAINING_MORALE_WEIGHT, training_factor * TRAINING_MORALE_WEIGHT)

        # Event effects
        morale += event_morale_delta

        return max(0.0, min(100.0, morale))

    def _compute_productivity(
        self,
        morale: float,
        training_spend: float,
        fires: int,
    ) -> float:
        """
        Productivity is driven primarily by morale.
        Recent firings create a short-term morale shock.
        """
        # Morale to productivity: 0.7 base + up to 0.6 bonus at max morale
        morale_multiplier = 0.7 + (morale / 100.0) * 0.6

        # Training boost — separate from morale
        training_boost = 0.0
        if training_spend > 0:
            training_boost = min(0.1,
                math.log(1 + training_spend / TRAINING_SPEND_SATURATION) * 0.1
            )

        # Firing shock — remaining staff are nervous
        firing_shock = min(0.15, fires * 0.03)

        raw = PRODUCTIVITY_BASELINE * morale_multiplier + training_boost * 10 - firing_shock * 10
        return max(10.0, min(100.0, raw))