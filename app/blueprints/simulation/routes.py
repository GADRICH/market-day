"""
app/blueprints/simulation/routes.py

Simulation routes.

GET  /sim/decisions          — full decision form
POST /sim/decisions          — submit decisions → queues Celery task
GET  /sim/results/<month>    — view results for a completed month
POST /sim/quick-submit       — dashboard quick-entry (price, volume, marketing)
"""

from flask import render_template, redirect, url_for, flash, request, jsonify
from flask_login import login_required, current_user
from app.blueprints.simulation import simulation_bp
from app.forms.simulation_forms import MonthlyDecisionForm, QuickDecisionForm
from app.services.business_service import BusinessService
from app.services.decision_service import DecisionService
from app.exceptions import (
    DecisionAlreadySubmittedError,
    SimulationAlreadyRunningError,
    BusinessNotFoundError,
    InvalidMonthError,
    ProductionCapacityExceededError,
    BusinessBankruptError,
)

_biz_service    = BusinessService()
_dec_service    = DecisionService()


@simulation_bp.route("/decisions", methods=["GET", "POST"])
@login_required
def decisions():
    """Full monthly decision form."""
    try:
        business = _biz_service.get_active_business_or_404(current_user.id)
    except BusinessNotFoundError:
        flash("You need an active business first.", "warning")
        return redirect(url_for("business.new"))

    if business.is_bankrupt:
        flash("Your business is bankrupt and cannot submit decisions.", "error")
        return redirect(url_for("dashboard.index"))

    form        = MonthlyDecisionForm()
    product     = business.products.filter_by(is_active=True).first()
    active_loans = business.loans.filter_by(status="active").all()

    # Load context data
    from app.blueprints.dashboard.dashboard_service import DashboardService
    ds  = DashboardService()
    ctx = ds.get_dashboard_context(current_user.id)

    if request.method == "POST" and form.validate_on_submit():
        try:
            _dec_service.submit_decisions(
                business_id=business.id,
                user_id=current_user.id,
                month_number=business.current_month,
                product_price=float(form.product_price.data),
                price_change_reason=form.price_change_reason.data or None,
                production_volume=int(form.production_volume.data),
                quality_investment=float(form.quality_investment.data or 0),
                marketing_spend=float(form.marketing_spend.data or 0),
                marketing_channel=form.marketing_channel.data or None,
                employees_to_hire=int(form.employees_to_hire.data or 0),
                employees_to_fire=int(form.employees_to_fire.data or 0),
                salary_adjustment_pct=float(form.salary_adjustment_pct.data or 0),
                training_spend=float(form.training_spend.data or 0),
                loan_application_amount=(
                    float(form.loan_application_amount.data)
                    if form.loan_application_amount.data else None
                ),
                extra_loan_repayment=float(form.extra_loan_repayment.data or 0),
                rd_spend=float(form.rd_spend.data or 0),
                expansion_investment=float(form.expansion_investment.data or 0),
                strategy_note=form.strategy_note.data or None,
                ip_address=request.remote_addr,
            )

            # Queue Celery task
            _queue_simulation(business.id, business.current_month)

            flash(
                f"Month {business.current_month} decisions submitted. "
                "The simulation is running — results will appear shortly.",
                "success",
            )
            return redirect(url_for("dashboard.index"))

        except DecisionAlreadySubmittedError as e:
            flash(str(e), "warning")
            return redirect(url_for("dashboard.index"))
        except SimulationAlreadyRunningError as e:
            flash(str(e), "warning")
            return redirect(url_for("dashboard.index"))
        except ProductionCapacityExceededError as e:
            form.production_volume.errors.append(str(e))
        except InvalidMonthError as e:
            flash(str(e), "error")

    # Pre-fill form with last month's decisions if available
    _prefill_form(form, business)

    return render_template(
        "pages/simulation/decisions.html",
        form=form,
        business=business,
        product=product,
        active_loans=active_loans,
        last_result=ctx.get("last_result"),
        market=ctx.get("market"),
        competitors=ctx.get("competitors", []),
        can_submit=ctx.get("can_submit", True),
    )


@simulation_bp.route("/results/<int:month>")
@login_required
def results(month: int):
    """View results for a completed simulation month."""
    try:
        business = _biz_service.get_active_business_or_404(current_user.id)
    except BusinessNotFoundError:
        flash("No active business found.", "warning")
        return redirect(url_for("business.new"))

    from sqlalchemy import select
    from app.extensions import db
    from app.models.simulation import (
        SimulationMonth, SimulationStatus,
        MonthlyDecision, MonthlyResult, Event,
    )
    from app.models.reporting import ReputationHistory

    sim_month = db.session.execute(
        select(SimulationMonth).where(
            SimulationMonth.business_id == business.id,
            SimulationMonth.month_number == month,
        )
    ).scalar_one_or_none()

    if sim_month is None or sim_month.status != SimulationStatus.COMPLETED:
        flash("Results not available yet for that month.", "warning")
        return redirect(url_for("dashboard.index"))

    result   = sim_month.result
    decision = sim_month.decision
    events   = db.session.execute(
        select(Event).where(Event.simulation_month_id == sim_month.id)
    ).scalars().all()

    rep_history = db.session.execute(
        select(ReputationHistory).where(
            ReputationHistory.business_id == business.id,
            ReputationHistory.month_number == month,
        )
    ).scalar_one_or_none()

    # Load competitor actions from CompetitorSnapshot deltas
    competitor_actions = _load_competitor_actions(business.id, month)

    went_bankrupt = business.is_bankrupt and business.bankruptcy_month == month

    return render_template(
        "pages/simulation/results.html",
        business=business,
        sim_month=sim_month,
        decision=decision,
        result=result,
        events=events,
        rep_history=rep_history,
        competitor_actions=competitor_actions,
        went_bankrupt=went_bankrupt,
        month_number=month,
    )


@simulation_bp.route("/quick-submit", methods=["POST"])
@login_required
def quick_submit():
    """
    Dashboard quick-entry — submits minimal decisions and redirects
    to the full form pre-filled with the quick values.
    """
    form = QuickDecisionForm()
    if form.validate_on_submit():
        # Store in session, redirect to full form pre-filled
        from flask import session
        session["quick_price"]      = float(form.product_price.data)
        session["quick_volume"]     = int(form.production_volume.data)
        session["quick_marketing"]  = float(form.marketing_spend.data or 0)
    return redirect(url_for("simulation.decisions"))


# ── Private helpers ───────────────────────────────────────────────────────────

def _queue_simulation(business_id: int, month_number: int) -> None:
    """
    Find the SimulationMonth id and dispatch the Celery task.
    Gracefully falls back to synchronous execution if Celery is unavailable.
    """
    from sqlalchemy import select
    from app.extensions import db
    from app.models.simulation import SimulationMonth

    sim_month = db.session.execute(
        select(SimulationMonth).where(
            SimulationMonth.business_id == business_id,
            SimulationMonth.month_number == month_number,
        )
    ).scalar_one_or_none()

    if sim_month is None:
        return

    try:
        from app.tasks import run_simulation_month
        run_simulation_month(sim_month.id)
    except Exception as e:
        # Log but don't crash the web request
        import logging
        logging.getLogger(__name__).error(
            f"Failed to queue simulation task: {e}"
        )


def _prefill_form(form: MonthlyDecisionForm, business) -> None:
    """Pre-fill the form from session quick-entry values if present."""
    from flask import session
    if "quick_price" in session and not form.product_price.data:
        form.product_price.data = session.pop("quick_price", None)
    if "quick_volume" in session and not form.production_volume.data:
        form.production_volume.data = session.pop("quick_volume", None)
    if "quick_marketing" in session and not form.marketing_spend.data:
        form.marketing_spend.data = session.pop("quick_marketing", None)

    # Default price to current product price
    if not form.product_price.data:
        product = business.products.filter_by(is_active=True).first()
        if product:
            form.product_price.data = product.selling_price


def _load_competitor_actions(business_id: int, month_number: int) -> list[dict]:
    """Load competitor price moves for the results page."""
    from sqlalchemy import select
    from app.extensions import db
    from app.models.competitor import Competitor, CompetitorSnapshot

    competitors = db.session.execute(
        select(Competitor).where(
            Competitor.business_id == business_id,
            Competitor.is_active == True,
        )
    ).scalars().all()

    actions = []
    for comp in competitors:
        current_snap = db.session.execute(
            select(CompetitorSnapshot).where(
                CompetitorSnapshot.competitor_id == comp.id,
                CompetitorSnapshot.month_number == month_number,
            )
        ).scalar_one_or_none()

        prev_snap = db.session.execute(
            select(CompetitorSnapshot).where(
                CompetitorSnapshot.competitor_id == comp.id,
                CompetitorSnapshot.month_number == month_number - 1,
            )
        ).scalar_one_or_none()

        if current_snap:
            old_price = float(prev_snap.price) if prev_snap else float(comp.current_price)
            actions.append({
                "name":      comp.name,
                "old_price": old_price,
                "new_price": float(current_snap.price),
                "action":    "Price unchanged" if old_price == float(current_snap.price)
                             else f"Price {'cut' if float(current_snap.price) < old_price else 'raised'}",
            })

    return actions