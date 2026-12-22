"""
app/blueprints/dashboard/routes.py

The logged-in home. Students land straight in the Market Day game;
notifications (e.g. teacher/admin announcements) live here too.
"""

from datetime import datetime, timezone
from flask import render_template, redirect, url_for
from flask_login import login_required, current_user
from sqlalchemy import select, update

from app.blueprints.dashboard import dashboard_bp
from app.extensions import db
from app.models.reporting import Notification


@dashboard_bp.route("/dashboard")
@login_required
def index():
    """GET /dashboard: teachers see their class, everyone else plays."""
    if current_user.is_teacher and not current_user.is_admin:
        return redirect(url_for("game.class_view"))
    return redirect(url_for("game.play"))


@dashboard_bp.route("/notifications")
@login_required
def notifications():
    """GET /notifications: notification inbox (marks everything read)."""
    items = db.session.execute(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).scalars().all()
    db.session.execute(
        update(Notification)
        .where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .values(is_read=True, read_at=datetime.now(timezone.utc))
    )
    db.session.commit()
    return render_template("pages/dashboard/notifications.html", notifications=items)
