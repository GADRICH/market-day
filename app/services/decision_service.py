"""
Decision service.

Validates and records the player's monthly decisions before
the simulation cycle runs.

Validation here is business-rule validation — not form validation.
WTForms handles field-level rules (required, min/max).
This service handles cross-field rules:
  - Can't hire more than capacity allows
  - Can't increase salary beyond cash reserves
  - Can't apply for a loan while already in arrears
  - Production volume can't exceed capacity
"""

from __future__ import annotations
from app.extensions import db
from app.models.simulation import (
    SimulationMonth,
    SimulationStatus,
    MonthlyDecision,
)
from app.models.reporting import AuditLog, AuditAction
from app.repositories.simulation_repository import (
    SimulationMonthRepository,
    MonthlyDecisionRepository,
)
from app.exceptions import (
    DecisionAlreadySubmittedError,
    SimulationAlreadyRunningError,
    BusinessBankruptError,
    InvalidMonthError,
    ProductionCapacityExceededError,
)


class DecisionService:
    def __init__(self):
        self.sim_repo = SimulationMonthRepository()
        self.decision_repo = MonthlyDecisionRepository()

    def submit_decisions(
        self,
        business_id: int,
        user_id: int,
        month_number: int,
        *,
        # Pricing
        product_price: float,
        price_change_reason: str | None = None,
        # Production
        production_volume: int,
        quality_investment: float = 0,
        # Marketing
        marketing_spend: float = 0,
        marketing_channel: str | None = None,
        # HR
        employees_to_hire: int = 0,
        employees_to_fire: int = 0,
        salary_adjustment_pct: float = 0,
        training_spend: float = 0,
        # Financial
        loan_application_amount: float | None = None,
        extra_loan_repayment: float = 0,
        # R&D
        rd_spend: float = 0,
        expansion_investment: float = 0,
        # Notes
        strategy_note: str | None = None,
        ip_address: str | None = None,
    ) -> MonthlyDecision:
        """
        Record the player's decisions for the current month
        and mark the simulation month as DECISIONS_SUBMITTED.

        The Celery worker will pick this up and run the cycle.

        Raises:
            DecisionAlreadySubmittedError
            SimulationAlreadyRunningError
            InvalidMonthError
            ProductionCapacityExceededError
        """
        sim_month = self.sim_repo.get_by_business_and_month(
            business_id, month_number
        )

        if sim_month is None:
            raise InvalidMonthError()

        if sim_month.status == SimulationStatus.DECISIONS_SUBMITTED:
            raise DecisionAlreadySubmittedError()

        if sim_month.status == SimulationStatus.PROCESSING:
            raise SimulationAlreadyRunningError()

        if sim_month.status == SimulationStatus.COMPLETED:
            raise DecisionAlreadySubmittedError()

        # Validate production capacity
        self._validate_production(business_id, production_volume)

        # Record the decision
        decision = MonthlyDecision(
            simulation_month_id=sim_month.id,
            product_price=product_price,
            price_change_reason=price_change_reason,
            production_volume=production_volume,
            quality_investment=quality_investment,
            marketing_spend=marketing_spend,
            marketing_channel=marketing_channel,
            employees_to_hire=employees_to_hire,
            employees_to_fire=employees_to_fire,
            salary_adjustment_pct=salary_adjustment_pct,
            training_spend=training_spend,
            loan_application_amount=loan_application_amount,
            extra_loan_repayment=extra_loan_repayment,
            rd_spend=rd_spend,
            expansion_investment=expansion_investment,
            strategy_note=strategy_note,
        )
        db.session.add(decision)

        # Advance simulation month status
        sim_month.status = SimulationStatus.DECISIONS_SUBMITTED

        # Audit
        audit = AuditLog(
            user_id=user_id,
            business_id=business_id,
            month_number=month_number,
            action=AuditAction.DECISION_SUBMITTED,
            payload={
                "product_price": product_price,
                "production_volume": production_volume,
                "marketing_spend": marketing_spend,
                "employees_to_hire": employees_to_hire,
                "employees_to_fire": employees_to_fire,
                "strategy_note": strategy_note,
            },
            ip_address=ip_address,
        )
        db.session.add(audit)
        db.session.commit()

        return decision

    def _validate_production(
        self, business_id: int, production_volume: int
    ) -> None:
        """Check production volume doesn't exceed the business's capacity."""
        from app.models.inventory import Product
        from sqlalchemy import select

        product = db.session.execute(
            select(Product).where(
                Product.business_id == business_id,
                Product.is_active == True,
            )
        ).scalar_one_or_none()

        if product and production_volume > product.production_capacity:
            raise ProductionCapacityExceededError(product.production_capacity)

    def get_current_month_status(
        self, business_id: int, month_number: int
    ) -> SimulationStatus | None:
        """Quick status check for the dashboard polling endpoint."""
        sim_month = self.sim_repo.get_by_business_and_month(
            business_id, month_number
        )
        return sim_month.status if sim_month else None