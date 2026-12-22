"""
Notification and audit models.

Notification — in-app alert (e.g. announcements from teachers or admins).
AuditLog — immutable write log for important operations (logins, admin actions,
           and history from the earlier version of the platform).
"""

from __future__ import annotations
import enum
from datetime import datetime, timezone
from app.extensions import db
from app.models.base import TimestampMixin



# ─── Notifications ────────────────────────────────────────────────────────────

class NotificationType(str, enum.Enum):
    EVENT = "event"
    RESULT = "result"
    ACHIEVEMENT = "achievement"
    LOAN = "loan"
    WARNING = "warning"
    INFO = "info"


class Notification(TimestampMixin, db.Model):
    """In-app alert for a player. Shown in the notification bell."""

    __tablename__ = "notifications"

    __table_args__ = (
        db.Index("ix_notifications_user_read", "user_id", "is_read"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    notification_type = db.Column(db.Enum(NotificationType), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    action_url = db.Column(db.String(512), nullable=True)
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    read_at = db.Column(db.DateTime(timezone=True), nullable=True)

    user = db.relationship("User", back_populates="notifications")

    def mark_read(self) -> None:
        self.is_read = True
        self.read_at = datetime.now(timezone.utc)

    def __repr__(self) -> str:
        return f"<Notification user={self.user_id} type={self.notification_type} read={self.is_read}>"



# ─── Audit Log ────────────────────────────────────────────────────────────────

class AuditAction(str, enum.Enum):
    DECISION_SUBMITTED = "decision_submitted"
    SIMULATION_RUN = "simulation_run"
    LOAN_APPLIED = "loan_applied"
    LOAN_APPROVED = "loan_approved"
    EMPLOYEE_HIRED = "employee_hired"
    EMPLOYEE_FIRED = "employee_fired"
    PRICE_CHANGED = "price_changed"
    BUSINESS_CREATED = "business_created"
    BUSINESS_BANKRUPT = "business_bankrupt"
    USER_LOGIN = "user_login"
    ADMIN_ACTION = "admin_action"


class AuditLog(TimestampMixin, db.Model):
    """
    Immutable write log for all critical operations.

    Never update or delete rows from this table.
    It is the authoritative record for teacher review and dispute resolution.
    INSERT-only — no updates, no deletes.
    """

    __tablename__ = "audit_logs"

    __table_args__ = (
        db.Index("ix_audit_user_action", "user_id", "action"),
        db.Index("ix_audit_business_month", "business_id", "month_number"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    business_id = db.Column(db.Integer, nullable=True, index=True)
    month_number = db.Column(db.Integer, nullable=True)
    action = db.Column(db.Enum(AuditAction), nullable=False, index=True)

    # Stores before/after state for changes, or the full decision payload
    payload = db.Column(db.JSON, nullable=True)
    ip_address = db.Column(db.String(45), nullable=True)  # supports IPv6
    user_agent = db.Column(db.String(512), nullable=True)

    user = db.relationship("User", back_populates="audit_logs")

    def __repr__(self) -> str:
        return (
            f"<AuditLog user={self.user_id} action={self.action} "
            f"business={self.business_id} month={self.month_number}>"
        )