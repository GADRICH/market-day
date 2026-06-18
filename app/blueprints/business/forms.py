"""
app/blueprints/business/forms.py

WTForms for business creation and settings.
"""

from flask_wtf import FlaskForm
from wtforms import StringField, SelectField, DecimalField, TextAreaField
from wtforms.validators import DataRequired, Length, NumberRange, Optional


class BusinessCreationForm(FlaskForm):
    name = StringField(
        "Business name",
        validators=[
            DataRequired(message="Your business needs a name."),
            Length(min=2, max=150, message="Name must be 2–150 characters."),
        ],
        render_kw={"placeholder": "e.g. Okonkwo Electronics Ltd"},
    )
    business_type_id = SelectField(
        "Industry",
        coerce=int,
        validators=[DataRequired(message="Please select an industry.")],
    )
    tagline = StringField(
        "Tagline (optional)",
        validators=[Optional(), Length(max=255)],
        render_kw={"placeholder": "e.g. Quality you can trust"},
    )

    def set_type_choices(self, business_types):
        """Populate the industry select field from seed data."""
        self.business_type_id.choices = [
            (bt.id, f"{bt.name} — ₦{bt.min_starting_capital:,.0f}–₦{bt.max_starting_capital:,.0f}")
            for bt in business_types
        ]