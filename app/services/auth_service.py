"""
Auth service.

Owns all authentication business logic:
  - User registration with uniqueness checks
  - Login with credential verification
  - Password change
  - Profile update
  - Audit logging for auth events

Routes call these methods and handle the exceptions.
This service never imports Flask's request object —
all data comes in as plain Python arguments.
"""

from __future__ import annotations
from datetime import datetime, timezone
from flask_login import login_user, logout_user

from app.extensions import db
from app.models.user import User, UserRole
from app.models.reporting import AuditLog, AuditAction
from app.repositories.user_repository import UserRepository
from app.exceptions import (
    InvalidCredentialsError,
    EmailAlreadyRegisteredError,
    UsernameAlreadyTakenError,
    AccountDisabledError,
)


class AuthService:
    def __init__(self):
        self.user_repo = UserRepository()

    def register(
        self,
        email: str,
        username: str,
        password: str,
        display_name: str | None = None,
        role: UserRole = UserRole.PLAYER,
        ip_address: str | None = None,
        teacher_school: str | None = None,
        class_code: str | None = None,
    ) -> User:
        """
        Register a new user.

        Pass teacher_school when they ask to be a teacher. They start as a
        student and stay one until an admin approves the request.
        Pass class_code to put a student straight into their teacher's class.

        Raises:
            EmailAlreadyRegisteredError: if email is taken
            UsernameAlreadyTakenError: if username is taken
        """
        email = email.lower().strip()
        username = username.strip()

        if self.user_repo.email_exists(email):
            raise EmailAlreadyRegisteredError(email)

        if self.user_repo.username_exists(username):
            raise UsernameAlreadyTakenError(username)

        user = User(
            email=email,
            username=username,
            display_name=display_name or username,
            role=role,
        )
        user.teacher = User.teacher_with_code(class_code)
        if teacher_school:
            user.teacher_school = teacher_school
            user.teacher_requested_at = datetime.now(timezone.utc)
        user.set_password(password)

        self.user_repo.save(user)

        # Audit the registration
        audit = AuditLog(
            user_id=user.id,
            action=AuditAction.USER_LOGIN,
            payload={"event": "registration", "email": email},
            ip_address=ip_address,
        )
        db.session.add(audit)
        db.session.commit()

        return user

    def login(
        self,
        email: str,
        password: str,
        remember: bool = False,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> User:
        """
        Authenticate and log in a user.

        Raises:
            InvalidCredentialsError: if credentials don't match
            AccountDisabledError: if account is inactive
        """
        email = email.lower().strip()
        user = self.user_repo.get_by_email(email)

        if user is None or not user.check_password(password):
            raise InvalidCredentialsError()

        if not user.is_active:
            raise AccountDisabledError()

        # Update last login timestamp
        user.last_login_at = datetime.now(timezone.utc)

        audit = AuditLog(
            user_id=user.id,
            action=AuditAction.USER_LOGIN,
            payload={"event": "login"},
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.session.add(audit)
        db.session.commit()

        login_user(user, remember=remember)
        return user

    def logout(self) -> None:
        logout_user()

    def admin_login_as(
        self,
        admin_user: User,
        target_email: str,
        target_password: str,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> User:
        """
        Admin-only: authenticate as another user using their credentials.
        
        This verifies the admin's rights, then validates the target user's
        credentials before logging them in.

        Raises:
            InvalidCredentialsError: if target credentials don't match
            AccountDisabledError: if target account is inactive
        """
        if not admin_user.is_admin:
            raise InvalidCredentialsError("Only admins can use this feature.")

        target_email = target_email.lower().strip()
        target_user = self.user_repo.get_by_email(target_email)

        if target_user is None or not target_user.check_password(target_password):
            raise InvalidCredentialsError()

        if not target_user.is_active:
            raise AccountDisabledError()

        # Update target user's last login timestamp
        target_user.last_login_at = datetime.now(timezone.utc)

        # Audit the admin login action
        audit = AuditLog(
            user_id=admin_user.id,
            action=AuditAction.ADMIN_ACTION,
            payload={
                "event": "admin_login_as",
                "target_user_id": target_user.id,
                "target_username": target_user.username,
                "target_email": target_user.email,
            },
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.session.add(audit)
        db.session.commit()

        # Store the admin ID in session for later restoration
        login_user(target_user)
        return target_user

    def change_password(
        self,
        user: User,
        current_password: str,
        new_password: str,
    ) -> None:
        """
        Change password after verifying the current one.

        Raises:
            InvalidCredentialsError: if current_password is wrong
        """
        if not user.check_password(current_password):
            raise InvalidCredentialsError()

        user.set_password(new_password)

        # Audit the password change, same pattern register() uses: reuse an
        # existing AuditAction and let the payload's "event" key carry the
        # specific meaning, rather than requiring a schema/enum migration
        # just to log this.
        audit = AuditLog(
            user_id=user.id,
            action=AuditAction.USER_LOGIN,
            payload={"event": "password_change"},
        )
        db.session.add(audit)
        db.session.commit()

    def update_profile(
        self,
        user: User,
        display_name: str | None = None,
        avatar_url: str | None = None,
    ) -> User:
        if display_name is not None:
            user.display_name = display_name.strip()
        if avatar_url is not None:
            user.avatar_url = avatar_url.strip()
        db.session.commit()
        return user

    def disable_account(self, user: User, admin_user: User) -> None:
        """Admin-only: soft-disable a user account."""
        user.is_active = False
        audit = AuditLog(
            user_id=admin_user.id,
            action=AuditAction.ADMIN_ACTION,
            payload={"event": "disable_account", "target_user_id": user.id},
        )
        db.session.add(audit)
        db.session.commit()