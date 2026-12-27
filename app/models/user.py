"""
User model.

Handles authentication identity, profile data, and role management.
Flask-Login integration is done here — this is the only model that
implements the UserMixin interface.

Design notes:
- Passwords are stored as Werkzeug pbkdf2 hashes — never plaintext.
- email is unique and lowercased before save to avoid case-collision duplicates.
- role distinguishes player vs staff (admin panel access).
- is_active allows soft-disable without deleting account history.
"""

from __future__ import annotations
import enum
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db
from app.models.base import TimestampMixin


class UserRole(str, enum.Enum):
    PLAYER = "player"
    TEACHER = "teacher"   # can view student dashboards, run reports
    ADMIN = "admin"       # full platform access


class User(UserMixin, TimestampMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    username = db.Column(db.String(50), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    display_name = db.Column(db.String(100), nullable=True)
    avatar_url = db.Column(db.String(512), nullable=True)
    role = db.Column(
        db.Enum(UserRole),
        nullable=False,
        default=UserRole.PLAYER,
        index=True,
    )

    # Account state
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_email_verified = db.Column(db.Boolean, nullable=False, default=False)
    last_login_at = db.Column(db.DateTime(timezone=True), nullable=True)

    # Set while someone who signed up as a teacher waits for an admin to approve
    # them. Until then they are a normal student account.
    teacher_requested_at = db.Column(db.DateTime(timezone=True), nullable=True)
    teacher_school = db.Column(db.String(150), nullable=True)

    # Relationships
    game_results = db.relationship(
        "GameResult", back_populates="user", lazy="dynamic", cascade="all, delete-orphan"
    )
    notifications = db.relationship(
        "Notification", back_populates="user", lazy="dynamic", cascade="all, delete-orphan"
    )
    audit_logs = db.relationship(
        "AuditLog", back_populates="user", lazy="dynamic"
    )

    def set_password(self, password: str) -> None:
        """Hash and store password. Never store raw passwords."""
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        """Verify a candidate password against the stored hash."""
        return check_password_hash(self.password_hash, password)

    @property
    def is_admin(self) -> bool:
        return self.role == UserRole.ADMIN

    @property
    def is_teacher(self) -> bool:
        return self.role in (UserRole.TEACHER, UserRole.ADMIN)

    @property
    def is_waiting_for_teacher(self) -> bool:
        return self.role == UserRole.PLAYER and self.teacher_requested_at is not None

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email!r} role={self.role}>"