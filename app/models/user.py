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
import secrets
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db
from app.models.base import TimestampMixin


# No 0/O, 1/I/L: students copy these codes from a board.
CLASS_CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CLASS_CODE_LENGTH = 6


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

    # A teacher has one class and gives students its code. A student is in one
    # class at most: teacher_id is the teacher who can see their games.
    class_code = db.Column(db.String(8), unique=True, nullable=True)
    teacher_id = db.Column(
        db.Integer, db.ForeignKey("users.id", name="fk_users_teacher_id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    teacher = db.relationship("User", remote_side=[id], foreign_keys=[teacher_id])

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

    def set_role(self, role: UserRole) -> None:
        """Change what this account can do, and leave behind what the old role needed."""
        self.role = role
        self.teacher_requested_at = None
        if role == UserRole.PLAYER:
            self.class_code = None
            User.query.filter_by(teacher_id=self.id).update({"teacher_id": None})
        else:
            self.teacher_id = None

    def ensure_class_code(self) -> str:
        """This teacher's class code, made the first time it is needed."""
        while self.class_code is None:
            code = "".join(secrets.choice(CLASS_CODE_LETTERS) for _ in range(CLASS_CODE_LENGTH))
            if User.query.filter_by(class_code=code).first() is None:
                self.class_code = code
        return self.class_code

    @staticmethod
    def teacher_with_code(code: str | None) -> "User | None":
        """The teacher whose class this is. Spaces, dashes and small letters are fine."""
        code = (code or "").replace(" ", "").replace("-", "").upper()
        teacher = User.query.filter_by(class_code=code, is_active=True).first() if code else None
        return teacher if teacher and teacher.is_teacher else None

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email!r} role={self.role}>"