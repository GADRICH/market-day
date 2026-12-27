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
from flask import Flask, url_for
from werkzeug.middleware.proxy_fix import ProxyFix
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
    # Load from an instance, not the class: ProductionConfig reads SECRET_KEY and
    # DATABASE_URL through properties, which only resolve on an instance.
    app.config.from_object(config_by_name[config_name]())

    # Behind a hosting proxy (Render, nginx) trust X-Forwarded-* headers so client
    # IPs (rate limiting) and https URLs are correct. PROXY_COUNT is how many
    # servers add their address on the way: 1 on Render, 2 on AWS (CloudFront, nginx).
    if app.config.get("BEHIND_PROXY"):
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=app.config["PROXY_COUNT"], x_proto=1, x_host=1)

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
    # Always configure logging, including in development. The previous
    # guard (`if not app.debug`) meant exceptions inside Celery tasks —
    # like a failed simulation cycle — were logged to a logger with no
    # attached handler and silently vanished. A developer running
    # `flask run` locally needs to see tracebacks just as much as
    # production does, arguably more.
    _configure_logging(app)

    # ── Import all models for Flask-Migrate discovery ─────────────────────────
    with app.app_context():
        from app.models import User, GameResult, Notification, AuditLog  # noqa: F401

    return app


def _register_blueprints(app: Flask) -> None:
    """Register all blueprints with their URL prefixes."""

    from app.blueprints.auth import auth_bp
    app.register_blueprint(auth_bp, url_prefix="/auth")

    from app.blueprints.marketing import marketing_bp
    app.register_blueprint(marketing_bp, url_prefix="/")

    from app.blueprints.dashboard import dashboard_bp
    app.register_blueprint(dashboard_bp, url_prefix="/")

    from app.blueprints.game import game_bp
    app.register_blueprint(game_bp)

    from app.blueprints.admin import admin_bp
    app.register_blueprint(admin_bp, url_prefix="/admin")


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
            "app_name": "Strefia",
            "asset_url": asset_url,
        }

    def asset_url(filename: str, **kwargs) -> str:
        """Static URL with ?v=<file's last change>, so browsers fetch a new build."""
        import os

        path = os.path.join(app.static_folder, filename)
        try:
            version = int(os.path.getmtime(path))
        except OSError:
            version = 0
        return url_for("static", filename=filename, v=version, **kwargs)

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


def _configure_logging(app: Flask) -> None:
    """
    Configure logging so exceptions are always visible somewhere.

    logging.basicConfig() is a no-op if the root logger already has
    handlers attached — which can happen depending on import order,
    other libraries, or a previous basicConfig call elsewhere. force=True
    guarantees our handler actually gets installed rather than silently
    doing nothing, which is exactly how a simulation cycle's exception
    can vanish into the void with no trace in the terminal.
    """
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        force=True,
    )
    app.logger.setLevel(logging.INFO)

    # Make sure our own app-level loggers (services, tasks, engine) also
    # propagate at INFO — without this, a logger created via
    # logging.getLogger(__name__) deep in app/tasks.py can default to
    # WARNING and swallow the .exception() call that matters most.
    logging.getLogger("app").setLevel(logging.INFO)

    try:
        import structlog
        structlog.configure(
            wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        )
    except ImportError:
        # structlog is optional in development — falls back to standard logging
        pass
    app.logger.info("Strefia starting up")