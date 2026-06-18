"""
app/blueprints/api/routes.py

JSON API endpoints.

All responses are JSON. Used by:
  - CEO dashboard status polling (simulation completion)
  - Chart.js data fetching (analytics charts)
  - Health check (deployment monitoring)
"""

from flask import jsonify, request, abort
from flask_login import login_required, current_user
from app.blueprints.api import api_bp
from app.extensions import db


# ── Simulation status ─────────────────────────────────────────────────────────

@api_bp.route("/v1/sim/status/<int:business_id>/<int:month>")
@login_required
def sim_status(business_id: int, month: int):
    """
    GET /api/v1/sim/status/<business_id>/<month>

    Returns the simulation status for a given business and month.
    The CEO dashboard polls this every 3 seconds while waiting for results.

    Response: {"status": "pending|decisions_submitted|processing|completed|failed"}
    """
    from sqlalchemy import select
    from app.models.simulation import SimulationMonth
    from app.models.business import Business

    # Security: only allow player to query their own business
    business = db.session.get(Business, business_id)
    if business is None or business.owner_id != current_user.id:
        abort(403)

    sim_month = db.session.execute(
        select(SimulationMonth).where(
            SimulationMonth.business_id == business_id,
            SimulationMonth.month_number == month,
        )
    ).scalar_one_or_none()

    if sim_month is None:
        return jsonify({"status": "not_found"}), 404

    response = {"status": sim_month.status.value}

    # Include result summary when completed
    if sim_month.status.value == "completed" and sim_month.result:
        r = sim_month.result
        response["result"] = {
            "net_profit":    float(r.net_profit),
            "revenue":       float(r.revenue),
            "cash_end":      float(r.cash_end),
            "units_sold":    r.units_sold,
            "results_url":   f"/sim/results/{month}",
        }

    return jsonify(response)


# ── Chart data endpoints ──────────────────────────────────────────────────────

@api_bp.route("/v1/charts/revenue/<int:business_id>")
@login_required
def chart_revenue(business_id: int):
    """
    GET /api/v1/charts/revenue/<business_id>

    Revenue and net profit time series for Chart.js.
    Returns last 12 months by default. Pass ?months=N to override.
    """
    from sqlalchemy import select
    from app.models.business import Business
    from app.models.simulation import SimulationMonth, MonthlyResult

    business = db.session.get(Business, business_id)
    if business is None or business.owner_id != current_user.id:
        abort(403)

    limit = min(int(request.args.get("months", 12)), 60)

    rows = db.session.execute(
        select(
            SimulationMonth.month_number,
            MonthlyResult.revenue,
            MonthlyResult.net_profit,
            MonthlyResult.gross_profit,
        )
        .join(MonthlyResult, MonthlyResult.simulation_month_id == SimulationMonth.id)
        .where(SimulationMonth.business_id == business_id)
        .order_by(SimulationMonth.month_number.desc())
        .limit(limit)
    ).all()

    data = [
        {
            "month":       r.month_number,
            "revenue":     float(r.revenue),
            "net_profit":  float(r.net_profit),
            "gross_profit": float(r.gross_profit),
        }
        for r in reversed(rows)
    ]

    return jsonify({"data": data, "business_id": business_id})


@api_bp.route("/v1/charts/expenses/<int:business_id>")
@login_required
def chart_expenses(business_id: int):
    """Monthly expense breakdown for stacked bar chart."""
    from sqlalchemy import select
    from app.models.business import Business
    from app.models.simulation import SimulationMonth, MonthlyResult

    business = db.session.get(Business, business_id)
    if business is None or business.owner_id != current_user.id:
        abort(403)

    limit = min(int(request.args.get("months", 12)), 60)

    rows = db.session.execute(
        select(
            SimulationMonth.month_number,
            MonthlyResult.salary_expense,
            MonthlyResult.marketing_expense,
            MonthlyResult.rent_expense,
            MonthlyResult.utilities_expense,
            MonthlyResult.loan_interest_expense,
            MonthlyResult.other_expenses,
        )
        .join(MonthlyResult, MonthlyResult.simulation_month_id == SimulationMonth.id)
        .where(SimulationMonth.business_id == business_id)
        .order_by(SimulationMonth.month_number.desc())
        .limit(limit)
    ).all()

    data = [
        {
            "month":     r.month_number,
            "salary":    float(r.salary_expense),
            "marketing": float(r.marketing_expense),
            "rent":      float(r.rent_expense),
            "utilities": float(r.utilities_expense),
            "interest":  float(r.loan_interest_expense),
            "other":     float(r.other_expenses),
        }
        for r in reversed(rows)
    ]

    return jsonify({"data": data})


@api_bp.route("/v1/charts/market-share/<int:business_id>")
@login_required
def chart_market_share(business_id: int):
    """Current market share distribution for donut chart."""
    from sqlalchemy import select
    from app.models.business import Business
    from app.models.competitor import Competitor

    business = db.session.get(Business, business_id)
    if business is None or business.owner_id != current_user.id:
        abort(403)

    competitors = db.session.execute(
        select(Competitor).where(
            Competitor.business_id == business_id,
            Competitor.is_active == True,
        )
    ).scalars().all()

    data = [{"name": business.name, "share": float(business.market_share_pct)}]
    for comp in competitors:
        data.append({
            "name":  comp.name,
            "share": float(comp.current_market_share_pct),
        })

    # Add "Other" slice if shares don't sum to 100
    total = sum(d["share"] for d in data)
    if total < 99.0:
        data.append({"name": "Other", "share": round(100 - total, 1)})

    return jsonify({"data": data})


@api_bp.route("/v1/charts/reputation/<int:business_id>")
@login_required
def chart_reputation(business_id: int):
    """Reputation score trend line data."""
    from sqlalchemy import select
    from app.models.business import Business
    from app.models.ing import ReputationHistory

    business = db.session.get(Business, business_id)
    if business is None or business.owner_id != current_user.id:
        abort(403)

    limit = min(int(request.args.get("months", 12)), 60)

    rows = db.session.execute(
        select(ReputationHistory)
        .where(ReputationHistory.business_id == business_id)
        .order_by(ReputationHistory.month_number.desc())
        .limit(limit)
    ).scalars().all()

    data = [
        {"month": r.month_number, "score": float(r.score)}
        for r in reversed(rows)
    ]

    return jsonify({"data": data})


# ── Notifications ─────────────────────────────────────────────────────────────

@api_bp.route("/v1/notifications/mark-read", methods=["POST"])
@login_required
def mark_notifications_read():
    """POST /api/v1/notifications/mark-read — mark all unread notifications read."""
    from app.services.notification_service import NotificationService
    NotificationService().mark_all_read(current_user.id)
    return jsonify({"success": True})


@api_bp.route("/v1/notifications/unread-count")
@login_required
def unread_notification_count():
    """GET /api/v1/notifications/unread-count"""
    from app.services.notification_service import NotificationService
    count = NotificationService().get_unread_count(current_user.id)
    return jsonify({"count": count})


# ── Health check ──────────────────────────────────────────────────────────────

@api_bp.route("/health")
def health():
    """
    GET /api/health

    Returns platform health status.
    Used by load balancers, uptime monitors, and deployment pipelines.
    Does not require authentication.
    """
    health_data = {"status": "ok", "db": "ok", "redis": "ok"}

    # Check DB connectivity
    try:
        db.session.execute(db.text("SELECT 1"))
    except Exception as e:
        health_data["db"] = f"error: {str(e)}"
        health_data["status"] = "degraded"

    # Check Redis connectivity (optional — graceful if Redis not configured)
    try:
        import redis as redis_client
        import os
        redis_url = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
        r = redis_client.from_url(redis_url, socket_connect_timeout=2)
        r.ping()
    except Exception:
        health_data["redis"] = "unavailable"
        # Redis unavailable is degraded, not down — simulation still works synchronously

    status_code = 200 if health_data["status"] == "ok" else 503
    return jsonify(health_data), status_code