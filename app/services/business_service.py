"""
Business service.

Handles the full lifecycle of a player's business:
  - Founding a new business
  - Updating business settings
  - Checking bankruptcy conditions
  - Advancing the current month
  - Computing business valuation
"""

from __future__ import annotations
from app.extensions import db
from app.models.business import Business, BusinessStatus
from app.models.reporting import AuditLog, AuditAction
from app.repositories.business_repository import BusinessRepository, BusinessTypeRepository
from app.repositories.simulation_repository import SimulationMonthRepository
from app.exceptions import (
    BusinessAlreadyExistsError,
    BusinessNotFoundError,
    BusinessBankruptError,
)


class BusinessService:
    def __init__(self):
        self.business_repo = BusinessRepository()
        self.type_repo = BusinessTypeRepository()
        self.sim_month_repo = SimulationMonthRepository()

    def found_business(
        self,
        user_id: int,
        name: str,
        business_type_id: int,
        tagline: str | None = None,
        starting_capital: float | None = None,
        ip_address: str | None = None,
    ) -> Business:
        """
        Create a new business for a user.

        Starting capital defaults to the midpoint of the type's allowed range.

        Raises:
            BusinessAlreadyExistsError: if user has an active business
            BusinessNotFoundError: if business_type_id is invalid
        """
        existing = self.business_repo.get_active_for_user(user_id)
        if existing is not None:
            raise BusinessAlreadyExistsError()

        business_type = self.type_repo.get_by_id(business_type_id)
        if business_type is None:
            raise BusinessNotFoundError()

        # Default starting capital to midpoint of allowed range
        if starting_capital is None:
            starting_capital = float(
                (business_type.min_starting_capital + business_type.max_starting_capital) / 2
            )
        else:
            starting_capital = max(
                float(business_type.min_starting_capital),
                min(float(business_type.max_starting_capital), starting_capital),
            )

        business = Business(
            owner_id=user_id,
            business_type_id=business_type_id,
            name=name.strip(),
            tagline=tagline.strip() if tagline else None,
            current_cash=starting_capital,
            net_worth=starting_capital,
            total_assets=starting_capital,
            total_liabilities=0,
            reputation_score=50.0,
            current_month=1,
        )
        self.business_repo.save(business)

        # Create the first simulation month immediately
        from app.models.simulation import SimulationMonth, SimulationStatus
        first_month = SimulationMonth(
            business_id=business.id,
            month_number=1,
            status=SimulationStatus.PENDING,
        )
        db.session.add(first_month)

        audit = AuditLog(
            user_id=user_id,
            business_id=business.id,
            month_number=1,
            action=AuditAction.BUSINESS_CREATED,
            payload={
                "name": name,
                "type": business_type.name,
                "starting_capital": starting_capital,
            },
            ip_address=ip_address,
        )
        db.session.add(audit)
        db.session.commit()

        return business

    def get_active_business_or_404(self, user_id: int) -> Business:
        business = self.business_repo.get_active_for_user(user_id)
        if business is None:
            raise BusinessNotFoundError()
        return business

    def advance_month(self, business: Business) -> None:
        """
        Move the business to the next simulation month.
        Called by the simulation orchestrator after a cycle completes.
        Creates the next SimulationMonth row.
        """
        from app.models.simulation import SimulationMonth, SimulationStatus

        next_month_number = business.current_month + 1
        business.current_month = next_month_number

        next_month = SimulationMonth(
            business_id=business.id,
            month_number=next_month_number,
            status=SimulationStatus.PENDING,
        )
        db.session.add(next_month)
        # Caller is responsible for commit

    def check_bankruptcy(self, business: Business) -> bool:
        """
        Trigger bankruptcy if the business has been cash-negative
        for SIM_BANKRUPTCY_LOSS_MONTHS consecutive months.
        Returns True if bankruptcy was triggered.
        """
        from flask import current_app
        threshold = current_app.config["SIM_BANKRUPTCY_LOSS_MONTHS"]

        if float(business.current_cash) < 0:
            business.consecutive_loss_months += 1
        else:
            business.consecutive_loss_months = 0

        if business.consecutive_loss_months >= threshold:
            business.status = BusinessStatus.BANKRUPT
            business.bankruptcy_month = business.current_month

            audit = AuditLog(
                user_id=business.owner_id,
                business_id=business.id,
                month_number=business.current_month,
                action=AuditAction.BUSINESS_BANKRUPT,
                payload={"consecutive_loss_months": business.consecutive_loss_months},
            )
            db.session.add(audit)
            return True

        return False

    def compute_valuation(self, business: Business) -> float:
        """
        Simple valuation: net worth × a reputation multiplier.
        Reputation above 50 boosts valuation; below 50 discounts it.
        """
        reputation_multiplier = 1.0 + (float(business.reputation_score) - 50) / 100
        return float(business.net_worth) * max(0.5, reputation_multiplier)

    def get_all_business_types(self):
        return self.type_repo.get_all_active()