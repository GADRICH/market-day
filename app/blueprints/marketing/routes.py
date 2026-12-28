"""
app/blueprints/marketing/routes.py

Public marketing routes — no login required.
This is the only blueprint mounted at the bare root that authenticated
users do NOT get redirected away from automatically; dashboard.index
still owns "/" for logged-in users via the existing redirect chain in
the dashboard blueprint, so this lives at a distinct path and "/" only
serves the landing page when the visitor is anonymous.
"""

from flask import Response, abort, render_template, redirect, url_for
from flask_login import current_user
from app.blueprints.marketing import marketing_bp

# The free lessons for teachers: address -> the name used in links.
# Each one is a template in templates/pages/lessons/.
LESSONS = {
    "demand-and-supply": "Demand and supply",
    "inflation": "Inflation",
    "price-controls": "Price controls",
}


@marketing_bp.app_context_processor
def _lessons():
    return {"lessons": LESSONS}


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


@marketing_bp.route("/lessons/<slug>")
def lesson(slug):
    """GET /lessons/<slug> — a free lesson for teachers. Signed-in teachers can read it too."""
    if slug not in LESSONS:
        abort(404)
    return render_template(f"pages/lessons/{slug}.html", slug=slug)


@marketing_bp.route("/robots.txt")
def robots():
    """GET /robots.txt — tells search engines what to skip and where the sitemap is."""
    lines = [
        "User-agent: *",
        "Disallow: /admin/",
        "Disallow: /game/",
        "",
        f"Sitemap: {url_for('marketing.sitemap', _external=True)}",
    ]
    return Response("\n".join(lines) + "\n", mimetype="text/plain")


@marketing_bp.route("/sitemap.xml")
def sitemap():
    """GET /sitemap.xml — the public pages, for search engines."""
    pages = [url_for(page, _external=True) for page in ("marketing.landing", "auth.register", "auth.login")]
    pages += [url_for("marketing.lesson", slug=slug, _external=True) for slug in LESSONS]
    urls = "".join(f"  <url><loc>{page}</loc></url>\n" for page in pages)
    return Response(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{urls}</urlset>\n",
        mimetype="application/xml",
    )
