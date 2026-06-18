"""
Employee and Department models.

Employees are individual staff records. Each belongs to one Department.
The employee_engine computes morale, productivity, and turnover each month
based on salary vs market rate, training investment, and working conditions.

Design notes:
- monthly_salary is stored as the agreed salary at hire time.
  Salary adjustments via MonthlyDecision update this column at month-end.
- morale_score (0–100) and productivity_score (0–100) are engine outputs,
  denormalized here for fast dashboard reads.
- hire_month and fire_month allow full HR history reconstruction.
- Department is seed data — not player-configurable in MVP.
"""

from __future__ import annotations
import enum
from app.extensions import db
from app.models.base import TimestampMixin


class EmployeeStatus(str, enum.Enum):
    ACTIVE = "active"
    FIRED = "fired"
    RESIGNED = "resigned"  # engine triggers this when morale drops too low


class Department(TimestampMixin, db.Model):
    """Seed table — functional departments available to all businesses."""

    __tablename__ = "departments"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.Text, nullable=True)

    # Salary band multipliers (applied to business_type base salary)
    salary_multiplier = db.Column(db.Numeric(4, 2), nullable=False, default=1.0)

    # Productivity contribution weight in the engine
    productivity_weight = db.Column(db.Numeric(4, 2), nullable=False, default=1.0)

    employees = db.relationship("Employee", back_populates="department")

    def __repr__(self) -> str:
        return f"<Department id={self.id} name={self.name!r}>"


class Employee(TimestampMixin, db.Model):
    """Individual staff member record."""

    __tablename__ = "employees"

    __table_args__ = (
        db.Index("ix_employees_business_status", "business_id", "status"),
        db.CheckConstraint(
            "morale_score >= 0 AND morale_score <= 100",
            name="ck_morale_range",
        ),
        db.CheckConstraint(
            "productivity_score >= 0 AND productivity_score <= 100",
            name="ck_productivity_range",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(
        db.Integer,
        db.ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    department_id = db.Column(
        db.Integer, db.ForeignKey("departments.id"), nullable=False
    )

    # Identity (generated names, not real people)
    first_name = db.Column(db.String(80), nullable=False)
    last_name = db.Column(db.String(80), nullable=False)
    job_title = db.Column(db.String(100), nullable=False)

    # Compensation
    monthly_salary = db.Column(db.Numeric(12, 2), nullable=False)

    # Engine outputs (denormalized for dashboard speed)
    morale_score = db.Column(db.Numeric(5, 2), nullable=False, default=70.0)
    productivity_score = db.Column(db.Numeric(5, 2), nullable=False, default=70.0)
    skill_level = db.Column(db.Integer, nullable=False, default=1)  # 1–5

    # Status and tenure
    status = db.Column(
        db.Enum(EmployeeStatus),
        nullable=False,
        default=EmployeeStatus.ACTIVE,
        index=True,
    )
    hire_month = db.Column(db.Integer, nullable=False)
    fire_month = db.Column(db.Integer, nullable=True)
    resignation_reason = db.Column(db.String(255), nullable=True)

    # Relationships
    business = db.relationship("Business", back_populates="employees")
    department = db.relationship("Department", back_populates="employees")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}"

    def __repr__(self) -> str:
        return (
            f"<Employee id={self.id} name={self.full_name!r} "
            f"status={self.status}>"
        )