"""
Base model mixin.

Every table in the platform inherits TimestampMixin, giving all records
created_at and updated_at columns with automatic population. This keeps
audit trails consistent without repetition across every model.
"""

from datetime import datetime, timezone
from app.extensions import db


class TimestampMixin:
    """Adds created_at and updated_at to any model."""

    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )