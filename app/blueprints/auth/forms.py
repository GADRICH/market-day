"""
app/blueprints/auth/forms.py

WTForms for authentication.
"""

from flask_wtf import FlaskForm
from wtforms import StringField, PasswordField, BooleanField, EmailField
from wtforms.validators import (
    DataRequired, Email, Length, EqualTo, Regexp, Optional
)


class LoginForm(FlaskForm):
    email = EmailField(
        "Email address",
        validators=[
            DataRequired(message="Email is required."),
            Email(message="Enter a valid email address."),
        ],
        render_kw={"placeholder": "you@example.com", "autocomplete": "email"},
    )
    password = PasswordField(
        "Password",
        validators=[DataRequired(message="Password is required.")],
        render_kw={"placeholder": "••••••••", "autocomplete": "current-password"},
    )
    remember = BooleanField("Keep me signed in")


class RegisterForm(FlaskForm):
    display_name = StringField(
        "Display name",
        validators=[
            DataRequired(message="Display name is required."),
            Length(min=2, max=100, message="Display name must be 2–100 characters."),
        ],
        render_kw={"placeholder": "e.g. Richie Okonkwo", "autocomplete": "name"},
    )
    username = StringField(
        "Username",
        validators=[
            DataRequired(message="Username is required."),
            Length(min=3, max=50, message="Username must be 3–50 characters."),
            Regexp(
                r"^[a-zA-Z0-9_]+$",
                message="Username may only contain letters, numbers, and underscores.",
            ),
        ],
        render_kw={"placeholder": "e.g. richie_ceo", "autocomplete": "username"},
    )
    email = EmailField(
        "Email address",
        validators=[
            DataRequired(message="Email is required."),
            Email(message="Enter a valid email address."),
            Length(max=254),
        ],
        render_kw={"placeholder": "you@example.com", "autocomplete": "email"},
    )
    password = PasswordField(
        "Password",
        validators=[
            DataRequired(message="Password is required."),
            Length(min=8, message="Password must be at least 8 characters."),
        ],
        render_kw={"placeholder": "At least 8 characters", "autocomplete": "new-password"},
    )
    password2 = PasswordField(
        "Confirm password",
        validators=[
            DataRequired(message="Please confirm your password."),
            EqualTo("password", message="Passwords do not match."),
        ],
        render_kw={"placeholder": "Repeat password", "autocomplete": "new-password"},
    )