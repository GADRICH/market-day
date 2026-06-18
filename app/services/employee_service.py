"""
app/services/employee_service.py

Employee Service.

Manages individual Employee records:
  1. Hiring — generates realistic Nigerian names, assigns department
  2. Firing — marks employees as FIRED, updates business.employee_count
  3. Payroll calculation — sum of all active employee salaries
  4. Post-simulation morale/productivity write-back
  5. Resignation processing

Called by:
  - decision_service after decisions submitted (hire/fire)
  - tasks.py after simulation cycle (morale update)
  - employees blueprint for HR dashboard
"""

from __future__ import annotations
import random
from sqlalchemy import select, func
from app.extensions import db
from app.models.employee import Employee, Department, EmployeeStatus
from app.models.business import Business
from app.exceptions import EmployeeNotFoundError, HiringCapReachedError


# Nigerian first and last name pools for realistic generated employees
FIRST_NAMES = [
    "Chukwuemeka", "Adaeze", "Babatunde", "Ngozi", "Emeka", "Chioma",
    "Oluwaseun", "Funmilayo", "Obinna", "Amara", "Damilola", "Ifeoma",
    "Taiwo", "Blessing", "Chidi", "Nneka", "Segun", "Adaora", "Kunle",
    "Obiageli", "Tunde", "Chiamaka", "Yemi", "Nkechi", "Rotimi", "Ebele",
    "Gbenga", "Uchenna", "Sola", "Ekene", "Femi", "Chidinma", "Wale",
    "Adunola", "Eze", "Ogechi", "Bode", "Ifunanya", "Kola", "Oyindamola",
]

LAST_NAMES = [
    "Okafor", "Adeyemi", "Eze", "Balogun", "Nwosu", "Fashola", "Obi",
    "Adesanya", "Chukwu", "Olawale", "Onyekachi", "Akinwande", "Nwachukwu",
    "Adeleke", "Obiora", "Babatunde", "Anyanwu", "Olanrewaju", "Okeke",
    "Afolabi", "Igwe", "Adekunle", "Onyeka", "Ogundele", "Ndukwe",
    "Adebayo", "Okoye", "Salami", "Nnaji", "Akintunde", "Ihejirika",
]

JOB_TITLES = {
    "Operations":  ["Operations Manager", "Logistics Coordinator", "Operations Officer", "Process Analyst"],
    "Sales":       ["Sales Executive", "Account Manager", "Sales Representative", "Business Development Officer"],
    "Marketing":   ["Marketing Officer", "Brand Manager", "Digital Marketing Specialist", "Content Creator"],
    "Finance":     ["Accountant", "Finance Officer", "Financial Analyst", "Accounts Manager"],
    "HR":          ["HR Officer", "Recruitment Specialist", "People Manager", "Payroll Officer"],
    "IT":          ["Software Developer", "IT Support Officer", "Systems Analyst", "Network Administrator"],
    "Production":  ["Production Supervisor", "Quality Controller", "Factory Officer", "Production Analyst"],
    "Management":  ["Operations Director", "Deputy Manager", "Head of Department", "Executive Officer"],
}


class EmployeeService:

    # ── Hiring ────────────────────────────────────────────────────────────────

    def hire(
        self,
        business: Business,
        count: int,
        department_name: str = "Operations",
        monthly_salary: float | None = None,
    ) -> list[Employee]:
        """
        Create Employee records for a hiring decision.

        Args:
            business:        the business hiring
            count:           number of employees to hire
            department_name: which department they join
            monthly_salary:  override salary (uses dept default if None)

        Returns:
            list of created Employee instances
        """
        if count <= 0:
            return []

        department = db.session.execute(
            select(Department).where(Department.name == department_name)
        ).scalar_one_or_none()

        if department is None:
            # Fallback to Operations
            department = db.session.execute(
                select(Department).limit(1)
            ).scalar_one_or_none()

        if department is None:
            # No departments seeded — create employees without department link
            return []

        base_salary = monthly_salary or self._default_salary(department)
        hired = []

        for _ in range(count):
            emp = Employee(
                business_id=business.id,
                department_id=department.id,
                first_name=random.choice(FIRST_NAMES),
                last_name=random.choice(LAST_NAMES),
                job_title=random.choice(JOB_TITLES.get(department.name, ["Officer"])),
                monthly_salary=round(base_salary * float(department.salary_multiplier), 2),
                morale_score=random.uniform(65.0, 80.0),
                productivity_score=random.uniform(60.0, 75.0),
                skill_level=random.randint(1, 3),
                status=EmployeeStatus.ACTIVE,
                hire_month=business.current_month,
            )
            db.session.add(emp)
            hired.append(emp)

        db.session.flush()

        # Update business employee count
        business.employee_count = self.count_active(business.id)

        return hired

    # ── Firing ────────────────────────────────────────────────────────────────

    def fire(
        self,
        business: Business,
        count: int,
    ) -> int:
        """
        Mark the most recently hired employees as FIRED.

        Returns:
            actual number of employees fired
        """
        if count <= 0:
            return 0

        # Fire most recently hired first (LIFO)
        candidates = db.session.execute(
            select(Employee)
            .where(
                Employee.business_id == business.id,
                Employee.status == EmployeeStatus.ACTIVE,
                Employee.department_id != self._management_dept_id(),
            )
            .order_by(Employee.hire_month.desc(), Employee.id.desc())
            .limit(count)
        ).scalars().all()

        fired_count = 0
        for emp in candidates:
            emp.status = EmployeeStatus.FIRED
            emp.fire_month = business.current_month
            fired_count += 1

        db.session.flush()
        business.employee_count = self.count_active(business.id)
        return fired_count

    # ── Resignations ─────────────────────────────────────────────────────────

    def process_resignations(
        self, business: Business, average_morale: float
    ) -> int:
        """
        Apply resignation logic after morale drops.
        Called by tasks.py after the simulation cycle.

        Returns:
            number of employees who resigned
        """
        if average_morale >= 40.0:
            return 0

        # p(resign) per employee when morale < 40
        p_resign = (40.0 - average_morale) / 100.0

        active_employees = db.session.execute(
            select(Employee).where(
                Employee.business_id == business.id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
        ).scalars().all()

        resigned = 0
        for emp in active_employees:
            if random.random() < p_resign:
                emp.status = EmployeeStatus.RESIGNED
                emp.fire_month = business.current_month
                emp.resignation_reason = "Low morale"
                resigned += 1

        if resigned > 0:
            db.session.flush()
            business.employee_count = self.count_active(business.id)

        return resigned

    # ── Post-simulation morale write-back ─────────────────────────────────────

    def update_morale_scores(
        self,
        business_id: int,
        new_morale: float,
        new_productivity: float,
    ) -> None:
        """
        Bulk-update morale and productivity for all active employees.
        Called after each simulation cycle.
        """
        db.session.execute(
            db.update(Employee)
            .where(
                Employee.business_id == business_id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
            .values(
                morale_score=round(new_morale, 2),
                productivity_score=round(new_productivity, 2),
            )
        )

    # ── Queries ───────────────────────────────────────────────────────────────

    def get_active_employees(self, business_id: int) -> list[Employee]:
        return db.session.execute(
            select(Employee)
            .where(
                Employee.business_id == business_id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
            .order_by(Employee.department_id, Employee.hire_month)
        ).scalars().all()

    def count_active(self, business_id: int) -> int:
        return db.session.execute(
            select(func.count(Employee.id)).where(
                Employee.business_id == business_id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
        ).scalar_one()

    def compute_monthly_payroll(self, business_id: int) -> float:
        """Sum of all active employee salaries."""
        result = db.session.execute(
            select(func.sum(Employee.monthly_salary)).where(
                Employee.business_id == business_id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
        ).scalar_one()
        return float(result or 0)

    def get_department_breakdown(self, business_id: int) -> list[dict]:
        """Employee counts and avg morale per department for HR dashboard."""
        rows = db.session.execute(
            select(
                Department.name,
                func.count(Employee.id).label("count"),
                func.avg(Employee.morale_score).label("avg_morale"),
                func.avg(Employee.monthly_salary).label("avg_salary"),
            )
            .join(Employee, Employee.department_id == Department.id)
            .where(
                Employee.business_id == business_id,
                Employee.status == EmployeeStatus.ACTIVE,
            )
            .group_by(Department.name)
            .order_by(func.count(Employee.id).desc())
        ).all()

        return [
            {
                "department": r.name,
                "count":      r.count,
                "avg_morale": round(float(r.avg_morale or 0), 1),
                "avg_salary": round(float(r.avg_salary or 0), 2),
            }
            for r in rows
        ]

    # ── Private helpers ───────────────────────────────────────────────────────

    def _default_salary(self, department: Department) -> float:
        """Base salary for a department (₦80k × dept multiplier)."""
        return 80_000 * float(department.salary_multiplier)

    def _management_dept_id(self) -> int | None:
        """ID of the Management department — never auto-fire managers."""
        mgmt = db.session.execute(
            select(Department).where(Department.name == "Management")
        ).scalar_one_or_none()
        return mgmt.id if mgmt else None