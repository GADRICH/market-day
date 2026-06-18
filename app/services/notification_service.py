"""
app/services/notification_service.py

Notification Service.

Creates in-app notifications for players. Called by:
  - tasks.py after simulation completes
  - loan_service when a loan is approved or denied
  - employee_service when mass resignations occur
  - achievement_service when an achievement is unlocked
  - event_engine result processing in the orchestrator

Notifications are stored in the notifications table and rendered
in the topbar bell icon via the dashboard template.
"""

from __future__ import annotations
from app.extensions import db
from app.models.reporting import Notification, NotificationType


class NotificationService:

    def create(
        self,
        user_id: int,
        notification_type: NotificationType,
        title: str,
        message: str,
        action_url: str | None = None,
    ) -> Notification:
        """Create and persist a single notification. Does not commit."""
        n = Notification(
            user_id=user_id,
            notification_type=notification_type,
            title=title,
            message=message,
            action_url=action_url,
        )
        db.session.add(n)
        return n

    def notify_simulation_complete(
        self,
        user_id: int,
        month_number: int,
        net_profit: float,
        went_bankrupt: bool = False,
    ) -> None:
        """Notify the player that their simulation month has completed."""
        if went_bankrupt:
            self.create(
                user_id=user_id,
                notification_type=NotificationType.WARNING,
                title="Your business has gone bankrupt",
                message=(
                    f"Month {month_number} results are in — unfortunately your "
                    f"business ran out of cash and has been declared bankrupt. "
                    f"Review your history and start fresh."
                ),
                action_url="/dashboard",
            )
        elif net_profit >= 0:
            self.create(
                user_id=user_id,
                notification_type=NotificationType.RESULT,
                title=f"Month {month_number} results ready",
                message=(
                    f"Your simulation is complete. Net profit: "
                    f"₦{net_profit:,.0f}. View your dashboard for details."
                ),
                action_url="/dashboard",
            )
        else:
            self.create(
                user_id=user_id,
                notification_type=NotificationType.WARNING,
                title=f"Month {month_number} results — loss recorded",
                message=(
                    f"Simulation complete. You recorded a loss of "
                    f"₦{abs(net_profit):,.0f} this month. Review expenses "
                    f"and adjust your strategy."
                ),
                action_url="/dashboard",
            )
        db.session.commit()

    def notify_loan_approved(
        self,
        user_id: int,
        amount: float,
        interest_rate: float,
        term_months: int,
    ) -> None:
        self.create(
            user_id=user_id,
            notification_type=NotificationType.LOAN,
            title="Loan application approved",
            message=(
                f"Your loan of ₦{amount:,.0f} has been approved at "
                f"{interest_rate:.1f}% over {term_months} months. "
                f"First repayment due next month."
            ),
            action_url="/loans",
        )
        db.session.commit()

    def notify_loan_denied(
        self,
        user_id: int,
        amount: float,
        reason: str,
    ) -> None:
        self.create(
            user_id=user_id,
            notification_type=NotificationType.WARNING,
            title="Loan application denied",
            message=f"Your loan application for ₦{amount:,.0f} was denied. Reason: {reason}",
            action_url="/loans",
        )
        db.session.commit()

    def notify_event(
        self,
        user_id: int,
        event_title: str,
        event_description: str,
        is_positive: bool,
        month_number: int,
    ) -> None:
        self.create(
            user_id=user_id,
            notification_type=NotificationType.EVENT,
            title=f"Month {month_number}: {event_title}",
            message=event_description,
            action_url="/dashboard",
        )
        # Events are batched and committed by the caller

    def notify_achievement(
        self,
        user_id: int,
        achievement_name: str,
        achievement_description: str,
        points: int,
    ) -> None:
        self.create(
            user_id=user_id,
            notification_type=NotificationType.ACHIEVEMENT,
            title=f"Achievement unlocked: {achievement_name}",
            message=f"{achievement_description} (+{points} points)",
            action_url="/achievements",
        )
        db.session.commit()

    def notify_low_cash_warning(
        self, user_id: int, cash_remaining: float, month_number: int
    ) -> None:
        self.create(
            user_id=user_id,
            notification_type=NotificationType.WARNING,
            title="Cash reserves critically low",
            message=(
                f"You have ₦{cash_remaining:,.0f} remaining entering month {month_number}. "
                f"Consider reducing expenses or applying for a loan."
            ),
            action_url="/loans",
        )
        db.session.commit()

    def get_unread(self, user_id: int, limit: int = 20) -> list[Notification]:
        from sqlalchemy import select
        return db.session.execute(
            select(Notification)
            .where(
                Notification.user_id == user_id,
                Notification.is_read == False,
            )
            .order_by(Notification.created_at.desc())
            .limit(limit)
        ).scalars().all()

    def get_unread_count(self, user_id: int) -> int:
        from sqlalchemy import select, func
        return db.session.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == user_id,
                Notification.is_read == False,
            )
        ).scalar_one()

    def mark_all_read(self, user_id: int) -> None:
        db.session.execute(
            db.update(Notification)
            .where(
                Notification.user_id == user_id,
                Notification.is_read == False,
            )
            .values(is_read=True)
        )
        db.session.commit()