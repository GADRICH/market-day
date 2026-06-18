"""
Simulation repository.

Covers simulation_months, monthly_decisions, monthly_results,
market_conditions, and events tables.

This is the most query-intensive repository — the simulation engine,
dashboard, and analytics service all depend on it heavily.
"""

from __future__ import annotations
from sqlalchemy import select
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.models.simulation import (
    SimulationMonth,
    SimulationStatus,
    MonthlyDecision,
    MonthlyResult,
    MarketCondition,
    Event,
)
from app.repositories.base_repository import BaseRepository


class SimulationMonthRepository(BaseRepository[SimulationMonth]):
    model = SimulationMonth

    def get_current_month(self, business_id: int) -> SimulationMonth | None:
        """The most recent simulation month for a business."""
        return db.session.execute(
            select(SimulationMonth)
            .where(SimulationMonth.business_id == business_id)
            .order_by(SimulationMonth.month_number.desc())
            .limit(1)
        ).scalar_one_or_none()

    def get_by_business_and_month(
        self, business_id: int, month_number: int
    ) -> SimulationMonth | None:
        return db.session.execute(
            select(SimulationMonth).where(
                SimulationMonth.business_id == business_id,
                SimulationMonth.month_number == month_number,
            )
        ).scalar_one_or_none()

    def get_with_result(
        self, business_id: int, month_number: int
    ) -> SimulationMonth | None:
        """Load month with its result — avoids N+1 on result display."""
        return db.session.execute(
            select(SimulationMonth)
            .options(
                joinedload(SimulationMonth.result),
                joinedload(SimulationMonth.decision),
            )
            .where(
                SimulationMonth.business_id == business_id,
                SimulationMonth.month_number == month_number,
            )
        ).scalar_one_or_none()

    def get_history(
        self, business_id: int, limit: int = 12
    ) -> list[SimulationMonth]:
        """Last N completed months — for trend charts."""
        return db.session.execute(
            select(SimulationMonth)
            .options(joinedload(SimulationMonth.result))
            .where(
                SimulationMonth.business_id == business_id,
                SimulationMonth.status == SimulationStatus.COMPLETED,
            )
            .order_by(SimulationMonth.month_number.desc())
            .limit(limit)
        ).scalars().all()

    def get_pending_jobs(self) -> list[SimulationMonth]:
        """
        All months awaiting simulation — Celery worker polls this.
        Ordered oldest first so early submissions run first.
        """
        return db.session.execute(
            select(SimulationMonth)
            .where(
                SimulationMonth.status == SimulationStatus.DECISIONS_SUBMITTED
            )
            .order_by(SimulationMonth.created_at.asc())
        ).scalars().all()

    def mark_processing(self, sim_month_id: int, task_id: str) -> None:
        db.session.execute(
            db.update(SimulationMonth)
            .where(SimulationMonth.id == sim_month_id)
            .values(
                status=SimulationStatus.PROCESSING,
                celery_task_id=task_id,
            )
        )

    def mark_completed(self, sim_month_id: int) -> None:
        from datetime import datetime, timezone
        db.session.execute(
            db.update(SimulationMonth)
            .where(SimulationMonth.id == sim_month_id)
            .values(
                status=SimulationStatus.COMPLETED,
                completed_at=datetime.now(timezone.utc),
            )
        )

    def mark_failed(self, sim_month_id: int) -> None:
        db.session.execute(
            db.update(SimulationMonth)
            .where(SimulationMonth.id == sim_month_id)
            .values(status=SimulationStatus.FAILED)
        )


class MonthlyDecisionRepository(BaseRepository[MonthlyDecision]):
    model = MonthlyDecision

    def get_for_month(
        self, simulation_month_id: int
    ) -> MonthlyDecision | None:
        return db.session.execute(
            select(MonthlyDecision).where(
                MonthlyDecision.simulation_month_id == simulation_month_id
            )
        ).scalar_one_or_none()


class MonthlyResultRepository(BaseRepository[MonthlyResult]):
    model = MonthlyResult

    def get_for_month(
        self, simulation_month_id: int
    ) -> MonthlyResult | None:
        return db.session.execute(
            select(MonthlyResult).where(
                MonthlyResult.simulation_month_id == simulation_month_id
            )
        ).scalar_one_or_none()

    def get_revenue_series(
        self, business_id: int, last_n_months: int = 12
    ) -> list[dict]:
        """
        Revenue and profit time series for Chart.js.
        Returns list of {month_number, revenue, net_profit}.
        """
        rows = db.session.execute(
            select(
                SimulationMonth.month_number,
                MonthlyResult.revenue,
                MonthlyResult.net_profit,
            )
            .join(
                SimulationMonth,
                MonthlyResult.simulation_month_id == SimulationMonth.id,
            )
            .where(SimulationMonth.business_id == business_id)
            .order_by(SimulationMonth.month_number.desc())
            .limit(last_n_months)
        ).all()
        return [
            {"month": r.month_number, "revenue": float(r.revenue), "net_profit": float(r.net_profit)}
            for r in reversed(rows)
        ]


class MarketConditionRepository(BaseRepository[MarketCondition]):
    model = MarketCondition

    def get_for_month(self, month_number: int) -> MarketCondition | None:
        return db.session.execute(
            select(MarketCondition).where(
                MarketCondition.month_number == month_number
            )
        ).scalar_one_or_none()

    def get_latest(self) -> MarketCondition | None:
        return db.session.execute(
            select(MarketCondition).order_by(
                MarketCondition.month_number.desc()
            ).limit(1)
        ).scalar_one_or_none()


class EventRepository(BaseRepository[Event]):
    model = Event

    def get_for_month(self, simulation_month_id: int) -> list[Event]:
        return db.session.execute(
            select(Event)
            .where(Event.simulation_month_id == simulation_month_id)
            .order_by(Event.severity.desc())
        ).scalars().all()