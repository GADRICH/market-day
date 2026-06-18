"""
app/blueprints/dashboard/dashboard_service.py

Dashboard service — assembles all context data the CEO dashboard needs
in a single call. Routes stay thin; this service does all the aggregation.

Returns a plain dict that the route passes directly to render_template().
Handles missing data gracefully — every key always present, never raises
a 500 from a missing month or empty history.
"""

from __future__ import annotations
from sqlalchemy import select
from app.extensions import db
from app.models.business import Business
from app.models.simulation import (
    SimulationMonth, SimulationStatus, MonthlyResult, MarketCondition, Event
)
from app.models.competitor import Competitor
from app.models.reporting import Notification


class DashboardService:

    def get_dashboard_context(self, user_id: int) -> dict:
        """
        Assemble full CEO dashboard context for the given user.

        Returns dict with all keys the template expects — never raises.
        """
        from app.repositories.business_repository import BusinessRepository
        from app.forms.simulation_forms import QuickDecisionForm

        biz_repo = BusinessRepository()
        business = biz_repo.get_active_for_user(user_id)

        # No active business → redirect handled in the route
        if business is None:
            return {"business": None}

        current_sim_month = self._get_current_month(business)
        last_result, prev_result = self._get_recent_results(business)
        market = self._get_market_condition(business.current_month)
        events = self._get_current_events(current_sim_month)
        competitors = self._get_competitors(business.id)
        revenue_series = self._get_revenue_series(business.id)
        unread_count = self._get_unread_count(user_id)

        can_submit = (
            current_sim_month is not None
            and current_sim_month.status == SimulationStatus.PENDING
        )

        return {
            "business":       business,
            "current_month":  current_sim_month,
            "last_result":    last_result,
            "prev_result":    prev_result,
            "market":         market,
            "events":         events,
            "competitors":    competitors,
            "revenue_series": revenue_series,
            "unread_count":   unread_count,
            "can_submit":     can_submit,
            "form":           QuickDecisionForm(),
        }

    def get_notifications_context(self, user_id: int, page: int = 1) -> dict:
        """Context for the notifications page."""
        from app.services.notification_service import NotificationService
        ns = NotificationService()
        notifications = db.session.execute(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
            .limit(50)
        ).scalars().all()

        # Mark all as read when viewed
        ns.mark_all_read(user_id)

        return {"notifications": notifications}

    # ── Private helpers ───────────────────────────────────────────────────────

    def _get_current_month(
        self, business: Business
    ) -> SimulationMonth | None:
        return db.session.execute(
            select(SimulationMonth)
            .where(
                SimulationMonth.business_id == business.id,
                SimulationMonth.month_number == business.current_month,
            )
        ).scalar_one_or_none()

    def _get_recent_results(
        self, business: Business
    ) -> tuple[MonthlyResult | None, MonthlyResult | None]:
        """Return (last_result, prev_result) — most recent two completed months."""
        rows = db.session.execute(
            select(MonthlyResult)
            .join(
                SimulationMonth,
                MonthlyResult.simulation_month_id == SimulationMonth.id,
            )
            .where(SimulationMonth.business_id == business.id)
            .order_by(SimulationMonth.month_number.desc())
            .limit(2)
        ).scalars().all()

        last   = rows[0] if len(rows) >= 1 else None
        prev   = rows[1] if len(rows) >= 2 else None
        return last, prev

    def _get_market_condition(
        self, month_number: int
    ) -> MarketCondition | None:
        return db.session.execute(
            select(MarketCondition).where(
                MarketCondition.month_number == month_number
            )
        ).scalar_one_or_none()

    def _get_current_events(
        self, sim_month: SimulationMonth | None
    ) -> list[Event]:
        if sim_month is None:
            return []
        return db.session.execute(
            select(Event)
            .where(Event.simulation_month_id == sim_month.id)
            .order_by(Event.severity.desc())
        ).scalars().all()

    def _get_competitors(self, business_id: int) -> list[Competitor]:
        return db.session.execute(
            select(Competitor)
            .where(
                Competitor.business_id == business_id,
                Competitor.is_active == True,
            )
            .order_by(Competitor.current_market_share_pct.desc())
        ).scalars().all()

    def _get_revenue_series(self, business_id: int) -> list[dict]:
        """Last 8 months revenue + net profit for the chart."""
        rows = db.session.execute(
            select(
                SimulationMonth.month_number,
                MonthlyResult.revenue,
                MonthlyResult.net_profit,
            )
            .join(
                MonthlyResult,
                MonthlyResult.simulation_month_id == SimulationMonth.id,
            )
            .where(SimulationMonth.business_id == business_id)
            .order_by(SimulationMonth.month_number.desc())
            .limit(8)
        ).all()

        return [
            {
                "month":      r.month_number,
                "revenue":    float(r.revenue),
                "net_profit": float(r.net_profit),
            }
            for r in reversed(rows)
        ]

    def _get_unread_count(self, user_id: int) -> int:
        from sqlalchemy import func
        return db.session.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == user_id,
                Notification.is_read == False,
            )
        ).scalar_one()