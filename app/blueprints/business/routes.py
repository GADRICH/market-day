"""
app/blueprints/business/routes.py

Business lifecycle routes.
"""

from flask import render_template, redirect, url_for, flash, request
from flask_login import login_required, current_user
from app.blueprints.business import business_bp
from app.blueprints.business.forms import BusinessCreationForm
from app.services.business_service import BusinessService
from app.exceptions import BusinessAlreadyExistsError, BusinessNotFoundError

_service = BusinessService()


@business_bp.route("/new", methods=["GET", "POST"])
@login_required
def new():
    """
    GET  /business/new  — show business creation form
    POST /business/new  — found a new business
    """
    # If user already has an active business, redirect to dashboard
    existing = _service.business_repo.get_active_for_user(current_user.id)
    if existing:
        flash("You already have an active business.", "warning")
        return redirect(url_for("dashboard.index"))

    form = BusinessCreationForm()
    business_types = _service.get_all_business_types()
    form.set_type_choices(business_types)

    if form.validate_on_submit():
        try:
            business = _service.found_business(
                user_id=current_user.id,
                name=form.name.data,
                business_type_id=form.business_type_id.data,
                tagline=form.tagline.data or None,
                ip_address=request.remote_addr,
            )
            flash(
                f"🎉 {business.name} has been founded! "
                f"Submit your first month's decisions to start the simulation.",
                "success",
            )
            return redirect(url_for("dashboard.index"))

        except BusinessAlreadyExistsError as e:
            flash(str(e), "warning")
            return redirect(url_for("dashboard.index"))
        except BusinessNotFoundError:
            flash("Invalid business type selected.", "error")

    return render_template(
        "pages/business/new.html",
        form=form,
        business_types=business_types,
    )


@business_bp.route("/settings", methods=["GET"])
@login_required
def settings():
    """GET /business/settings — view business settings."""
    business = _service.get_active_business_or_404(current_user.id)
    return render_template("pages/business/settings.html", business=business)