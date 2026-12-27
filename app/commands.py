"""
app/commands.py

Flask CLI commands.

Usage:
    flask user set-role student@example.com teacher
    flask user set-role me@example.com admin

Strefia needs no seed data: the game runs in the browser and only
finished results are stored.
"""

from __future__ import annotations
import click
from flask.cli import with_appcontext
from app.extensions import db


def register_commands(app):
    """Register all CLI commands with the Flask app."""
    app.cli.add_command(user_group)


@click.group("user")
def user_group():
    """User management commands."""


@user_group.command("set-role")
@click.argument("email")
@click.argument("role", type=click.Choice(["player", "teacher", "admin"]))
@with_appcontext
def set_role(email: str, role: str):
    """Give an existing account the player, teacher or admin role."""
    from app.models.user import User, UserRole

    user = db.session.execute(db.select(User).where(User.email == email.lower().strip())).scalar_one_or_none()
    if user is None:
        raise click.ClickException(f"No account with email {email}")
    user.role = UserRole(role)
    user.teacher_requested_at = None
    db.session.commit()
    click.echo(f"{user.email} is now a {role}.")
