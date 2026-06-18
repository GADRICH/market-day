"""
app/__init__.py

Application factory.

create_app(config_name) is the single entry point for building the
Flask application. Called by:
  - wsgi.py in production
  - tests/conftest.py in the test suite
  - `flask run` in development (via FLASK_APP=wsgi:app)

The factory pattern allows multiple app instances — one per test
function — which is critical for test isolation.
"""

from __future__ import annotations
import logging
from flask import Flask
from app.extensions import db, migrate, login_manager, csrf, cache, limiter
from app.config import config_by_name


def create_app(config_name: str = "development") -> Flask:
    """
    Build and configure the Flask application.

    Args:
        config_name: one of 'development', 'testing', 'staging', 'production'

    Returns:
        Configured Flask application instance
    """
    app = Flask(__name__, instance_relative_config=False)
    app.config.from_object(config_by_name[config_name])

    # ── Initialise extensions ─────────────────────────────────────────────────
    db.init_app(app)
    migrate.init_app(app, db)
    login_manager.init_app(app)
    csrf.init_app(app)
    cache.init_app(app)
    limiter.init_app(app)

    # ── User loader for Flask-Login ───────────────────────────────────────────
    from app.models.user import User

    @login_manager.user_loader
    def load_user(user_id: str):
        return db.session.get(User, int(user_id))

    # ── Register blueprints ───────────────────────────────────────────────────
    _register_blueprints(app)

    # ── Register CLI commands ─────────────────────────────────────────────────
    from app.commands import register_commands
    register_commands(app)

    # ── Register error handlers ───────────────────────────────────────────────
    _register_error_handlers(app)

    # ── Jinja2 globals and filters ────────────────────────────────────────────
    _register_template_globals(app)

    # ── Logging ───────────────────────────────────────────────────────────────
    if not app.debug and not app.testing:
        _configure_logging(app)

    # ── Import all models for Flask-Migrate discovery ─────────────────────────
    with app.app_context():
        from app.models import (  # noqa: F401
            User, Business, BusinessType, SimulationMonth,
        )

    return app


def _register_blueprints(app: Flask) -> None:
    """Register all blueprints with their URL prefixes."""

    from app.blueprints.auth import auth_bp
    app.register_blueprint(auth_bp, url_prefix="/auth")

    from app.blueprints.dashboard import dashboard_bp
    app.register_blueprint(dashboard_bp, url_prefix="/")

    from app.blueprints.business import business_bp
    app.register_blueprint(business_bp, url_prefix="/business")

    from app.blueprints.simulation import simulation_bp
    app.register_blueprint(simulation_bp, url_prefix="/sim")

    from app.blueprints.api import api_bp
    app.register_blueprint(api_bp, url_prefix="/api")


def _register_error_handlers(app: Flask) -> None:
    """Register custom HTTP error pages."""
    from flask import render_template

    @app.errorhandler(404)
    def not_found(e):
        return render_template("errors/404.html"), 404

    @app.errorhandler(403)
    def forbidden(e):
        return render_template("errors/403.html"), 403

    @app.errorhandler(500)
    def server_error(e):
        return render_template("errors/500.html"), 500


def _register_template_globals(app: Flask) -> None:
    """Add global variables and filters available in every Jinja2 template."""
    from datetime import datetime, timezone

    @app.context_processor
    def inject_globals():
        return {
            "now": datetime.now(timezone.utc),
            "app_name": "BizPlatform",
        }

    @app.template_filter("naira")
    def naira_filter(value) -> str:
        """Format a number as Nigerian Naira."""
        try:
            return f"₦{float(value):,.0f}"
        except (TypeError, ValueError):
            return "₦0"

    @app.template_filter("pct")
    def pct_filter(value, places: int = 1) -> str:
        """Format a number as a percentage."""
        try:
            return f"{float(value):.{places}f}%"
        except (TypeError, ValueError):
            return "0.0%"

    @app.template_filter("month_label")
    def month_label_filter(month_number: int) -> str:
        """Convert simulation month number to a readable label."""
        months = [
            "Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
        ]
        return months[(month_number - 1) % 12]


def _configure_logging(app: Flask) -> None:
    """Configure structured logging for production."""
    logging.basicConfig(level=logging.INFO)
    app.logger.setLevel(logging.INFO)
    try:
        import structlog
        structlog.configure(
            wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        )
    except ImportError:
        # structlog is optional in development — falls back to standard logging
        pass
    app.logger.info("BizPlatform starting up")