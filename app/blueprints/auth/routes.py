"""
app/blueprints/auth/routes.py

Authentication routes.

Routes never touch the database directly. All logic goes through
auth_service. Routes handle:
  - Parsing the HTTP request
  - Calling the service
  - Catching domain exceptions
  - Flashing user messages
  - Redirecting / rendering templates
"""

from flask import render_template, redirect, url_for, flash, request, session
from flask_login import login_required, current_user
from app.blueprints.auth import auth_bp
from app.blueprints.auth.forms import LoginForm, RegisterForm, ChangePasswordForm
from app.services.auth_service import AuthService
from app.exceptions import (
    InvalidCredentialsError,
    EmailAlreadyRegisteredError,
    UsernameAlreadyTakenError,
    AccountDisabledError,
)
from app.extensions import limiter

_service = AuthService()


def _is_local_path(target: str | None) -> bool:
    """
    True only for a path on this site, such as "/game/history".

    Browsers read "//evil.example" and "/\\evil.example" as another website,
    and drop tabs and newlines, so "/<tab>/evil.example" is one too.
    """
    return (
        bool(target)
        and target.startswith("/")
        and not target.startswith("//")
        and "\\" not in target
        and target.isprintable()
    )


def _post_login_redirect():
    """Return the correct landing page based on the current user's role."""
    if current_user.is_admin:
        return redirect(url_for("admin.index"))
    return redirect(url_for("dashboard.index"))


@auth_bp.route("/login", methods=["GET", "POST"])
@limiter.limit("30 per minute", methods=["POST"])  # per IP; a class signs in together
def login():
    """
    GET  /auth/login  — render login form
    POST /auth/login  — authenticate user
    """
    if current_user.is_authenticated:
        return _post_login_redirect()

    form = LoginForm()

    if form.validate_on_submit():
        try:
            _service.login(
                email=form.email.data,
                password=form.password.data,
                remember=form.remember.data,
                ip_address=request.remote_addr,
                user_agent=request.user_agent.string,
            )
            next_page = request.args.get("next")
            if _is_local_path(next_page):
                return redirect(next_page)
            return _post_login_redirect()

        except InvalidCredentialsError as e:
            flash(str(e), "error")
        except AccountDisabledError as e:
            flash(str(e), "error")

    return render_template("pages/auth/login.html", form=form)


@auth_bp.route("/register", methods=["GET", "POST"])
@limiter.limit("60 per hour", methods=["POST"])  # per IP; a class registers together
def register():
    """
    GET  /auth/register  — render registration form
    POST /auth/register  — create new account
    """
    if current_user.is_authenticated:
        return _post_login_redirect()

    form = RegisterForm()
    if request.method == "GET" and request.args.get("type") == "teacher":
        form.account_type.data = "teacher"

    if form.validate_on_submit():
        try:
            user = _service.register(
                email=form.email.data,
                username=form.username.data,
                password=form.password.data,
                display_name=form.display_name.data,
                ip_address=request.remote_addr,
                teacher_school=form.school.data if form.account_type.data == "teacher" else None,
                class_code=form.class_code.data if form.account_type.data == "student" else None,
            )
            # Auto-login after registration
            _service.login(
                email=form.email.data,
                password=form.password.data,
                ip_address=request.remote_addr,
            )
            if user.is_waiting_for_teacher:
                flash(
                    f"Welcome to Strefia, {user.display_name}! An admin will check your teacher "
                    "account. You can play the game while you wait.",
                    "success",
                )
            elif user.teacher:
                flash(
                    f"Welcome to Strefia, {user.display_name}! You're in {user.teacher.display_name}'s class.",
                    "success",
                )
            else:
                flash(
                    f"Welcome to Strefia, {user.display_name}! Pick something to sell and open your stall.",
                    "success",
                )
            return redirect(url_for("game.play"))

        except EmailAlreadyRegisteredError as e:
            form.email.errors.append(str(e))
        except UsernameAlreadyTakenError as e:
            form.username.errors.append(str(e))

    return render_template("pages/auth/register.html", form=form)


# @auth_bp.route("/logout")
# @login_required
# def logout():
#     """GET /auth/logout — end session and redirect to login."""
#     _service.logout()
#     flash("You have been signed out.", "info")
#     return redirect(url_for("auth.login"))

@auth_bp.route("/logout")
@login_required
def logout():
    """GET /auth/logout — end session, or return to admin if impersonating."""
    if session.get("impersonator_admin_id"):
        return redirect(url_for("admin.stop_impersonating"))
    _service.logout()
    flash("You have been signed out.", "info")
    return redirect(url_for("auth.login"))


@auth_bp.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    """
    GET  /auth/profile — view profile
    POST /auth/profile — update display name or avatar

    Password changes are handled by a separate form on the same page,
    posted to auth.change_password, so a mistyped display name update
    can't accidentally touch password state and vice versa.
    """
    if request.method == "POST":
        display_name = request.form.get("display_name", "").strip()
        if display_name:
            _service.update_profile(current_user, display_name=display_name)
            flash("Profile updated.", "success")
        else:
            flash("Display name cannot be empty.", "error")
        return redirect(url_for("auth.profile"))

    change_password_form = ChangePasswordForm()
    return render_template(
        "pages/auth/profile.html", change_password_form=change_password_form
    )


@auth_bp.route("/profile/change-password", methods=["POST"])
@login_required
@limiter.limit("10 per hour")
def change_password():
    """
    POST /auth/profile/change-password — set a new password while logged in.

    Used both for a routine password change and for a user finishing the
    admin-issued-temporary-password flow: they log in with the temp
    password, land on their profile, and set something only they know.
    """
    form = ChangePasswordForm()

    if form.validate_on_submit():
        try:
            _service.change_password(
                user=current_user,
                current_password=form.current_password.data,
                new_password=form.new_password.data,
            )
            flash("Password updated. Use it next time you log in.", "success")
            return redirect(url_for("auth.profile"))
        except InvalidCredentialsError:
            form.current_password.errors.append("Current password is incorrect.")
    else:
        for field, errors in form.errors.items():
            for error in errors:
                flash(error, "error")

    return render_template("pages/auth/profile.html", change_password_form=form)


@auth_bp.route("/forgot-password", methods=["GET", "POST"])
def forgot_password():
    """
    GET  /auth/forgot-password — show request form
    POST /auth/forgot-password — send reset email (stub for MVP)

    Full email-sending implementation is out of scope for MVP —
    this route exists so the link on the login page resolves correctly
    and shows a clear "feature coming soon" message rather than a 500.
    """
    if request.method == "POST":
        flash(
            "Password reset is not yet available. Please contact your "
            "teacher or administrator to reset your password.",
            "info",
        )
        return redirect(url_for("auth.login"))

    return render_template("pages/auth/forgot_password.html")