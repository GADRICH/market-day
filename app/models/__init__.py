"""
Models package.

Import all models here so Flask-Migrate can discover them
and so the rest of the app has a single, clean import surface:

    from app.models import User, GameResult
"""

from app.models.user import User, UserRole
from app.models.game import GameResult, LiveGame
from app.models.reporting import (
    Announcement,
    Notification,
    NotificationType,
    AuditLog,
    AuditAction,
)

__all__ = [
    "User", "UserRole",
    "GameResult", "LiveGame",
    "Announcement", "Notification", "NotificationType",
    "AuditLog", "AuditAction",
]
