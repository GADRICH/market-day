"""
app/blueprints/dashboard/routes.py

Dashboard routes — all authenticated views.
"""

from flask import render_template, redirect, url_for, flash
from flask_login import login_required, current_user
from app.blueprints.dashboard import dashboard_bp
from app.blueprints.dashboard.dashboard_service import DashboardService

_service = DashboardService()


@dashboard_bp.route("/")
@login_required
def index():
    """
    GET /  — CEO Dashboard.
    Redirects to business creation if player has no active business.
    """
    ctx = _service.get_dashboard_context(current_user.id)

    if ctx.get("business") is None:
        flash(
            "Welcome! Start by founding your first business.",
            "info",
        )
        return redirect(url_for("business.new"))

    return render_template("pages/dashboard/index.html", **ctx)


@dashboard_bp.route("/notifications")
@login_required
def notifications():
    """GET /notifications — notification inbox."""
    ctx = _service.get_notifications_context(current_user.id)
    return render_template("pages/dashboard/notifications.html", **ctx)