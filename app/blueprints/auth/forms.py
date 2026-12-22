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


class AdminLoginForm(FlaskForm):
    """Form for admins to log in as another user using their credentials."""
    email = EmailField(
        "User email",
        validators=[
            DataRequired(message="Email is required."),
            Email(message="Enter a valid email address."),
        ],
        render_kw={"placeholder": "user@example.com", "autocomplete": "email"},
    )
    password = PasswordField(
        "User password",
        validators=[DataRequired(message="Password is required.")],
        render_kw={"placeholder": "••••••••", "autocomplete": "current-password"},
    )


class ChangePasswordForm(FlaskForm):
    """
    Form for a logged-in user to set a new password.

    Used both for a routine password change and for finishing the
    admin-issued-temporary-password flow: the user logs in with the temp
    password (as "current"), then sets one only they know.
    """
    current_password = PasswordField(
        "Current password",
        validators=[DataRequired(message="Enter your current password.")],
        render_kw={"placeholder": "••••••••", "autocomplete": "current-password"},
    )
    new_password = PasswordField(
        "New password",
        validators=[
            DataRequired(message="Enter a new password."),
            Length(min=8, message="Password must be at least 8 characters."),
        ],
        render_kw={"placeholder": "At least 8 characters", "autocomplete": "new-password"},
    )
    confirm_password = PasswordField(
        "Confirm new password",
        validators=[
            DataRequired(message="Please confirm your new password."),
            EqualTo("new_password", message="Passwords do not match."),
        ],
        render_kw={"placeholder": "Repeat new password", "autocomplete": "new-password"},
    )