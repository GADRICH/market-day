"""
Models package.

Import all models here so Flask-Migrate can discover them
and so the rest of the app has a single, clean import surface:

    from app.models import User, Business, SimulationMonth
"""

from app.models.user import User, UserRole
from app.models.business import Business, BusinessType, BusinessStatus
from app.models.simulation import (
    SimulationMonth,
    SimulationStatus,
    MonthlyDecision,
    MonthlyResult,
    MarketCondition,
    Event,
    EventCategory,
    EventSeverity,
)
from app.models.employee import Employee, Department, EmployeeStatus
from app.models.inventory import Product, Inventory
from app.models.loan import Loan, LoanRepayment, LoanStatus
from app.models.competitor import (
    Competitor,
    CompetitorStrategy,
    CompetitorSnapshot,
    CompetitorPersonality,
)
from app.models.reporting import (
    FinancialReport,
    ReputationHistory,
    Notification,
    NotificationType,
    Achievement,
    AchievementCategory,
    UserAchievement,
    AuditLog,
    AuditAction,
)

__all__ = [
    "User", "UserRole",
    "Business", "BusinessType", "BusinessStatus",
    "SimulationMonth", "SimulationStatus",
    "MonthlyDecision", "MonthlyResult",
    "MarketCondition", "Event", "EventCategory", "EventSeverity",
    "Employee", "Department", "EmployeeStatus",
    "Product", "Inventory",
    "Loan", "LoanRepayment", "LoanStatus",
    "Competitor", "CompetitorStrategy", "CompetitorSnapshot", "CompetitorPersonality",
    "FinancialReport", "ReputationHistory",
    "Notification", "NotificationType",
    "Achievement", "AchievementCategory", "UserAchievement",
    "AuditLog", "AuditAction",
]