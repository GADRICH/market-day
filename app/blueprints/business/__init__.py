"""
app/blueprints/business/__init__.py
"""

from flask import Blueprint

business_bp = Blueprint(
    "business",
    __name__,
    template_folder="../../templates",
)

from app.blueprints.business import routes  # noqa: E402, F401