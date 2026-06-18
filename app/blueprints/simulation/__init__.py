"""
app/blueprints/simulation/__init__.py
"""

from flask import Blueprint

simulation_bp = Blueprint(
    "simulation",
    __name__,
    template_folder="../../templates",
)

from app.blueprints.simulation import routes  # noqa: E402, F401