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

from flask import render_template, redirect, url_for, flash, request
from flask_login import login_required, current_user
from app.blueprints.auth import auth_bp
from app.blueprints.auth.forms import LoginForm, RegisterForm
from app.services.auth_service import AuthService
from app.exceptions import (
    InvalidCredentialsError,
    EmailAlreadyRegisteredError,
    UsernameAlreadyTakenError,
    AccountDisabledError,
)
from app.extensions import limiter

_service = AuthService()


@auth_bp.route("/login", methods=["GET", "POST"])
@limiter.limit("20 per minute")
def login():
    """
    GET  /auth/login  — render login form
    POST /auth/login  — authenticate user
    """
    if current_user.is_authenticated:
        return redirect(url_for("dashboard.index"))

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
            # Only allow relative redirects (prevent open redirect)
            if next_page and next_page.startswith("/"):
                return redirect(next_page)
            return redirect(url_for("dashboard.index"))

        except InvalidCredentialsError as e:
            flash(str(e), "error")
        except AccountDisabledError as e:
            flash(str(e), "error")

    return render_template("pages/auth/login.html", form=form)


@auth_bp.route("/register", methods=["GET", "POST"])
@limiter.limit("10 per hour")
def register():
    """
    GET  /auth/register  — render registration form
    POST /auth/register  — create new account
    """
    if current_user.is_authenticated:
        return redirect(url_for("dashboard.index"))

    form = RegisterForm()

    if form.validate_on_submit():
        try:
            user = _service.register(
                email=form.email.data,
                username=form.username.data,
                password=form.password.data,
                display_name=form.display_name.data,
                ip_address=request.remote_addr,
            )
            # Auto-login after registration
            _service.login(
                email=form.email.data,
                password=form.password.data,
                ip_address=request.remote_addr,
            )
            flash(
                f"Welcome to BizPlatform, {user.display_name}! "
                f"Start by founding your first business.",
                "success",
            )
            return redirect(url_for("business.new"))

        except EmailAlreadyRegisteredError as e:
            form.email.errors.append(str(e))
        except UsernameAlreadyTakenError as e:
            form.username.errors.append(str(e))

    return render_template("pages/auth/register.html", form=form)


@auth_bp.route("/logout")
@login_required
def logout():
    """GET /auth/logout — end session and redirect to login."""
    _service.logout()
    flash("You have been signed out.", "info")
    return redirect(url_for("auth.login"))


@auth_bp.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    """
    GET  /auth/profile — view profile
    POST /auth/profile — update display name or avatar
    """
    return render_template("pages/auth/profile.html")

@auth_bp.route("/forgot-password", methods=["GET", "POST"])
def forgot_password():
    return render_template("pages/auth/forgot_password.html")