"""
Domain exceptions.

Typed exceptions allow services to signal specific failure modes
without leaking database or Flask internals to the route layer.

Routes catch these exceptions and convert them to appropriate
HTTP responses or flash messages — they never catch raw SQLAlchemy
or Python built-in exceptions from service calls.

Usage in a service:
    if business is None:
        raise BusinessNotFoundError(business_id)

Usage in a route:
    try:
        result = business_service.get_dashboard_data(business_id)
    except BusinessNotFoundError:
        abort(404)
    except SimulationAlreadyRunningError as e:
        flash(str(e), "warning")
"""


class BizPlatformError(Exception):
    """Base class for all domain errors."""
    pass


# ── Auth errors ───────────────────────────────────────────────────────────────

class AuthError(BizPlatformError):
    pass

class InvalidCredentialsError(AuthError):
    def __str__(self):
        return "Invalid email or password."

class EmailAlreadyRegisteredError(AuthError):
    def __init__(self, email: str):
        self.email = email
    def __str__(self):
        return f"An account with email '{self.email}' already exists."

class UsernameAlreadyTakenError(AuthError):
    def __init__(self, username: str):
        self.username = username
    def __str__(self):
        return f"Username '{self.username}' is already taken."

class AccountDisabledError(AuthError):
    def __str__(self):
        return "Your account has been disabled. Please contact support."


# ── Business errors ───────────────────────────────────────────────────────────

class BusinessError(BizPlatformError):
    pass

class BusinessNotFoundError(BusinessError):
    def __init__(self, business_id: int | None = None):
        self.business_id = business_id
    def __str__(self):
        return "Business not found."

class BusinessAlreadyExistsError(BusinessError):
    def __str__(self):
        return "You already have an active business. Retire it before starting a new one."

class BusinessBankruptError(BusinessError):
    def __str__(self):
        return "This business is bankrupt and cannot take further actions."


# ── Simulation errors ─────────────────────────────────────────────────────────

class SimulationError(BizPlatformError):
    pass

class SimulationAlreadyRunningError(SimulationError):
    def __str__(self):
        return "A simulation is already processing for this month. Please wait."

class DecisionAlreadySubmittedError(SimulationError):
    def __str__(self):
        return "You have already submitted decisions for this month."

class NoDecisionSubmittedError(SimulationError):
    def __str__(self):
        return "Please submit your monthly decisions before running the simulation."

class SimulationMonthNotFoundError(SimulationError):
    def __str__(self):
        return "Simulation month not found."

class InvalidMonthError(SimulationError):
    def __str__(self):
        return "Cannot access a future simulation month."


# ── Loan errors ───────────────────────────────────────────────────────────────

class LoanError(BizPlatformError):
    pass

class LoanApplicationDeniedError(LoanError):
    def __init__(self, reason: str):
        self.reason = reason
    def __str__(self):
        return f"Loan application denied: {self.reason}"

class ExcessiveDebtError(LoanError):
    def __str__(self):
        return "Total debt would exceed the maximum allowed debt-to-equity ratio."

class InsufficientCashError(LoanError):
    def __str__(self):
        return "Insufficient cash to make this payment."


# ── Employee errors ───────────────────────────────────────────────────────────

class EmployeeError(BizPlatformError):
    pass

class HiringCapReachedError(EmployeeError):
    def __init__(self, cap: int):
        self.cap = cap
    def __str__(self):
        return f"You cannot hire more than {self.cap} employees at once per month."

class EmployeeNotFoundError(EmployeeError):
    def __str__(self):
        return "Employee not found."


# ── Inventory / product errors ────────────────────────────────────────────────

class InventoryError(BizPlatformError):
    pass

class InvalidPriceError(InventoryError):
    def __str__(self):
        return "Selling price must be greater than zero."

class ProductionCapacityExceededError(InventoryError):
    def __init__(self, capacity: int):
        self.capacity = capacity
    def __str__(self):
        return f"Production volume cannot exceed capacity of {self.capacity} units."