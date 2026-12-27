"""
app/blueprints/auth/forms.py

WTForms for authentication.
"""

from flask_wtf import FlaskForm
from app.models.user import User
from wtforms import StringField, PasswordField, BooleanField, EmailField, RadioField
from wtforms.validators import (
    DataRequired, Email, Length, EqualTo, Regexp, Optional, ValidationError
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
    account_type = RadioField(
        "I am a",
        choices=[("student", "Student"), ("teacher", "Teacher")],
        default="student",
    )
    school = StringField(
        "School",
        filters=[lambda value: value.strip() if value else value],
        validators=[Length(max=150, message="School name must be 150 characters or fewer.")],
    )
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

    class_code = StringField("Class code", validators=[Length(max=20, message="That class code is too long.")])

    def validate_class_code(self, field):
        if self.account_type.data == "student" and (field.data or "").strip() and not User.teacher_with_code(field.data):
            raise ValidationError("We can't find that class. Check the code with your teacher, or leave it empty.")

    def validate_school(self, field):
        if self.account_type.data == "teacher" and not field.data:
            raise ValidationError("Tell us your school, so we can approve your teacher account.")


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