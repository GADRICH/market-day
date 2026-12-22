"""
app/blueprints/marketing/routes.py

Public marketing routes — no login required.
This is the only blueprint mounted at the bare root that authenticated
users do NOT get redirected away from automatically; dashboard.index
still owns "/" for logged-in users via the existing redirect chain in
the dashboard blueprint, so this lives at a distinct path and "/" only
serves the landing page when the visitor is anonymous.
"""

from flask import render_template, redirect, url_for
from flask_login import current_user
from app.blueprints.marketing import marketing_bp


@marketing_bp.route("/")
def landing():
    """
    GET / — public marketing landing page.

    Logged-in users are sent straight to their dashboard instead of
    seeing the marketing page again.
    """
    if current_user.is_authenticated:
        return redirect(url_for("dashboard.index"))
    return render_template("pages/marketing/landing.html")