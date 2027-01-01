from functools import wraps
import secrets
import string
from flask import render_template, abort, jsonify, redirect, url_for, flash, request, session
from flask_login import login_required, current_user, login_user
from sqlalchemy import func
from app.blueprints.admin import admin_bp
from app.blueprints.auth.forms import AdminLoginForm
from app.services.auth_service import AuthService
from app.extensions import db, limiter
from app.models.user import User, UserRole
from app.models.game import GameResult, LiveGame
from app.models.reporting import Announcement, AuditLog, AuditAction, Notification, NotificationType
from app.exceptions import (
    InvalidCredentialsError,
    AccountDisabledError,
)


def admin_required(f):
    @wraps(f)
    @login_required
    def decorated(*args, **kwargs):
        if not current_user.is_admin:
            abort(403)
        return f(*args, **kwargs)
    return decorated


def _log(action, business_id=None, month_number=None, payload=None):
    """Write an audit trail entry for an admin action."""
    db.session.add(AuditLog(
        user_id=current_user.id,
        business_id=business_id,
        month_number=month_number,
        action=action,
        payload=payload,
        ip_address=request.remote_addr,
        user_agent=request.user_agent.string,
    ))


def _generate_temp_password(length: int = 12) -> str:
    """
    Generate a random, human-typeable temporary password.

    Uses `secrets` (not `random`) since this value is used as a real
    credential, even if only a short-lived one.
    """
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _waiting_teachers():
    """Students who asked to be teachers and have not had an answer, oldest first."""
    return User.query.filter(
        User.role == UserRole.PLAYER, User.teacher_requested_at.isnot(None)
    ).order_by(User.teacher_requested_at)


@admin_bp.route("/")
@admin_required
def index():
    user_counts = dict(
        db.session.query(User.role, func.count(User.id)).group_by(User.role).all()
    )
    total_games = db.session.query(func.count(GameResult.id)).scalar() or 0
    players_who_played = db.session.query(func.count(func.distinct(GameResult.user_id))).scalar() or 0
    grade_counts = dict(
        db.session.query(GameResult.grade, func.count(GameResult.id)).group_by(GameResult.grade).all()
    )
    bust_games = GameResult.query.filter_by(went_bust=True).count()

    recent_logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(12).all()
    recent_games = GameResult.query.order_by(GameResult.created_at.desc()).limit(6).all()

    ctx = {
        "total_users": sum(user_counts.values()),
        "player_count": user_counts.get(UserRole.PLAYER, 0),
        "teacher_count": user_counts.get(UserRole.TEACHER, 0),
        "admin_count": user_counts.get(UserRole.ADMIN, 0),
        "waiting_teachers": _waiting_teachers().count(),
        "total_games": total_games,
        "players_who_played": players_who_played,
        "grade_counts": grade_counts,
        "bust_games": bust_games,
        "recent_logs": recent_logs,
        "recent_games": recent_games,
    }
    return render_template("pages/admin/index.html", **ctx)


# The dashboard asks every 3 seconds, often from the same IP address as a class
# that is playing, so it has its own limit.
@admin_bp.route("/live")
@admin_required
@limiter.limit("60 per minute", key_func=lambda: f"watch-{current_user.get_id()}")
def live():
    """Who is playing right now and their scores, highest first."""
    response = jsonify({"players": [
        {
            "id": g.user_id,
            "name": g.user.display_name or g.user.username,
            "product": g.product,
            "week": g.week,
            "score": g.score,
            "start_cash": g.start_cash,
            "day": g.day,
            "game_days": g.game_days,
            "closes": g.closes,
            "finished": g.finished,
            "went_bust": g.went_bust,
            "grade": g.grade,
        }
        for g in LiveGame.on_chart()
    ]})
    response.headers["Cache-Control"] = "no-store"
    return response


@admin_bp.route("/users")
@admin_required
def users():
    all_users = User.query.order_by(User.created_at.desc()).all()
    # One-time reveal: popped so it only ever shows once, right after a reset,
    # and never survives a plain page refresh or gets left sitting in session.
    reset_result = session.pop("reset_password_result", None)
    return render_template(
        "pages/admin/users.html", users=all_users, reset_result=reset_result,
        waiting=_waiting_teachers().all(),
    )


@admin_bp.route("/login", methods=["GET", "POST"])
@admin_required
def admin_login():
    """
    GET  /admin/login  — render form for admin to log in as another user
    POST /admin/login  — authenticate and log in as the target user
    """
    form = AdminLoginForm()

    if form.validate_on_submit():
        try:
            auth_service = AuthService()
            target_email = form.email.data or ""
            target_password = form.password.data or ""
            
            auth_service.admin_login_as(
                admin_user=current_user,
                target_email=target_email,
                target_password=target_password,
                ip_address=request.remote_addr,
                user_agent=request.user_agent.string,
            )
            target_user = User.query.filter_by(email=target_email.lower().strip()).first()
            if target_user:
                flash(
                    f"Logged in as {target_user.display_name or target_user.username}. "
                    f"Go to <a href='{url_for('admin.users')}'>Users</a> to stop impersonating.",
                    "info"
                )
            return redirect(url_for("dashboard.index"))
        except InvalidCredentialsError:
            flash("Invalid email or password.", "error")
        except AccountDisabledError:
            flash("This account is disabled.", "error")

    return render_template("pages/admin/login.html", form=form)


@admin_bp.route("/users/<int:user_id>/impersonate", methods=["POST"])
@admin_required
def impersonate(user_id):
    """Log in as another user to see the platform through their eyes."""
    target = User.query.get_or_404(user_id)

    if target.is_admin:
        flash("You can't impersonate another admin.", "error")
        return redirect(url_for("admin.users"))

    session["impersonator_admin_id"] = current_user.id
    _log(AuditAction.ADMIN_ACTION, payload={
        "action": "impersonate_start",
        "target_user_id": target.id,
        "target_username": target.username,
    })
    db.session.commit()

    login_user(target)
    flash(f"Viewing as {target.display_name or target.username}.", "info")
    return redirect(url_for("dashboard.index"))


@admin_bp.route("/stop-impersonating")
@login_required
def stop_impersonating():
    """Return to the admin account after impersonating a user."""
    admin_id = session.pop("impersonator_admin_id", None)
    if not admin_id:
        return redirect(url_for("dashboard.index"))

    admin_user = User.query.get(admin_id)
    if not admin_user:
        flash("Could not restore your admin session — please log in again.", "error")
        return redirect(url_for("auth.login"))

    login_user(admin_user)
    flash("Returned to admin account.", "info")
    return redirect(url_for("admin.users"))


@admin_bp.route("/users/<int:user_id>/reset-password", methods=["POST"])
@admin_required
def reset_password(user_id):
    """
    Generate a new temporary password for a user who has forgotten theirs.

    This is an interim MVP measure — see auth.forgot_password, which is a
    stub until email delivery is wired up. Until then, admins can issue a
    temporary password directly and relay it to the user out-of-band.
    """
    target = User.query.get_or_404(user_id)

    if target.id == current_user.id:
        flash("Use your own account settings to change your password.", "error")
        return redirect(url_for("admin.users"))

    temp_password = _generate_temp_password()
    target.set_password(temp_password)

    _log(AuditAction.ADMIN_ACTION, payload={
        "action": "reset_password",
        "target_user_id": target.id,
        "target_username": target.username,
    })
    db.session.commit()

    # Full detail (including the plaintext temp password) goes into a
    # one-time session value, rendered as a card on the next page load only.
    session["reset_password_result"] = {
        "user_id": target.id,
        "username": target.username,
        "display_name": target.display_name or target.username,
        "email": target.email,
        "password": temp_password,
    }

    flash(
        f"Password for {target.display_name or target.username} has been reset.",
        "success",
    )
    return redirect(url_for("admin.users"))


@admin_bp.route("/users/<int:user_id>/teacher", methods=["POST"])
@admin_required
def set_teacher(user_id):
    """
    Decide who is a teacher. Teachers can see their students' games, so only
    an admin can turn an account into one.

    decision=approve  — make this student a teacher
    decision=decline  — turn down their request; they stay a student
    decision=remove   — turn a teacher back into a student
    """
    target = User.query.get_or_404(user_id)
    name = target.display_name or target.username
    decision = request.form.get("decision")

    if decision == "approve" and target.role == UserRole.PLAYER:
        target.set_role(UserRole.TEACHER)
        title = "You're now a teacher on Strefia"
        message = "Open My class to find your class code. Give it to your students so they can join."
        result = f"{name} is now a teacher."
    elif decision == "decline" and target.is_waiting_for_teacher:
        title = "Your teacher account wasn't approved"
        message = "You can still play Strefia as a student. Contact the site admin if you think this is a mistake."
        result = f"{name} stays a student."
    elif decision == "remove" and target.role == UserRole.TEACHER:
        target.set_role(UserRole.PLAYER)
        title = "Your account is now a student account"
        message = "You can still play Strefia. Contact the site admin if you think this is a mistake."
        result = f"{name} is now a student."
    else:
        flash("That account has already changed. Nothing was done.", "error")
        return redirect(url_for("admin.users"))

    target.teacher_requested_at = None
    db.session.add(Notification(
        user_id=target.id,
        notification_type=NotificationType.INFO,
        title=title,
        message=message,
    ))
    _log(AuditAction.ADMIN_ACTION, payload={
        "action": f"teacher_{decision}",
        "target_user_id": target.id,
        "target_username": target.username,
    })
    db.session.commit()
    flash(result, "success")
    return redirect(url_for("admin.users"))


@admin_bp.route("/games")
@admin_required
def games():
    """Every finished Strefia game, newest first."""
    results = GameResult.query.order_by(GameResult.created_at.desc()).limit(200).all()
    return render_template("pages/admin/games.html", results=results)


@admin_bp.route("/announcements", methods=["GET", "POST"])
@admin_required
def announcements():
    """Broadcast a notification to all users or a filtered audience."""
    if request.method == "POST":
        title = request.form.get("title", "").strip()
        message = request.form.get("message", "").strip()
        audience = request.form.get("audience", "all")

        if not title or not message:
            flash("Title and message are required.", "error")
            return redirect(url_for("admin.announcements"))

        query = User.query
        if audience == "players":
            query = query.filter_by(role=UserRole.PLAYER)
        elif audience == "teachers":
            query = query.filter_by(role=UserRole.TEACHER)

        recipients = query.all()
        announcement = Announcement(
            title=title, message=message, audience=audience, recipient_count=len(recipients)
        )
        db.session.add(announcement)
        db.session.flush()  # gives the announcement its id
        for u in recipients:
            db.session.add(Notification(
                user_id=u.id,
                announcement_id=announcement.id,
                notification_type=NotificationType.INFO,
                title=title,
                message=message,
            ))

        _log(AuditAction.ADMIN_ACTION, payload={
            "action": "announcement",
            "title": title,
            "audience": audience,
            "recipient_count": len(recipients),
        })
        db.session.commit()

        flash(f"Announcement sent to {len(recipients)} user(s).", "success")
        return redirect(url_for("admin.announcements"))

    sent = Announcement.query.order_by(Announcement.created_at.desc(), Announcement.id.desc()).all()
    return render_template("pages/admin/announcements.html", sent=sent)


@admin_bp.route("/announcements/<int:announcement_id>/delete", methods=["POST"])
@admin_required
def delete_announcement(announcement_id):
    """Delete a sent announcement and take it off everyone's notice board."""
    announcement = db.session.get(Announcement, announcement_id)
    if announcement is None:
        flash("That announcement was already deleted.", "info")
        return redirect(url_for("admin.announcements"))

    title = announcement.title
    Notification.query.filter_by(announcement_id=announcement.id).delete(synchronize_session=False)
    db.session.delete(announcement)
    _log(AuditAction.ADMIN_ACTION, payload={
        "action": "announcement_deleted",
        "title": title,
    })
    db.session.commit()

    flash(f"“{title}” was deleted from everyone's notice board.", "success")
    return redirect(url_for("admin.announcements"))
