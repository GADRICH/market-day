"""
User repository.

All database queries touching the users table live here.
The auth_service and admin_service call these methods —
they never write SQLAlchemy queries themselves.
"""

from __future__ import annotations
from sqlalchemy import select, func
from app.extensions import db
from app.models.user import User, UserRole
from app.repositories.base_repository import BaseRepository


class UserRepository(BaseRepository[User]):
    model = User

    def get_by_email(self, email: str) -> User | None:
        return db.session.execute(
            select(User).where(User.email == email.lower().strip())
        ).scalar_one_or_none()

    def get_by_username(self, username: str) -> User | None:
        return db.session.execute(
            select(User).where(User.username == username.strip())
        ).scalar_one_or_none()

    def email_exists(self, email: str) -> bool:
        return self.get_by_email(email) is not None

    def username_exists(self, username: str) -> bool:
        return self.get_by_username(username) is not None

    def get_active_players(self, page: int = 1, per_page: int = 20):
        return db.paginate(
            select(User).where(
                User.role == UserRole.PLAYER,
                User.is_active == True,
            ).order_by(User.created_at.desc()),
            page=page,
            per_page=per_page,
            error_out=False,
        )

    def count_by_role(self, role: UserRole) -> int:
        return db.session.execute(
            select(func.count(User.id)).where(User.role == role)
        ).scalar_one()

    def search(self, query: str, page: int = 1, per_page: int = 20):
        """Search users by username or email — for admin panel."""
        pattern = f"%{query}%"
        return db.paginate(
            select(User).where(
                db.or_(
                    User.username.ilike(pattern),
                    User.email.ilike(pattern),
                )
            ).order_by(User.username),
            page=page,
            per_page=per_page,
            error_out=False,
        )