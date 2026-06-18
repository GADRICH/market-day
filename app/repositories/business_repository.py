"""
Business repository.

Covers the businesses and business_types tables.
The dashboard, simulation, and analytics services
all depend on these queries.
"""

from __future__ import annotations
from sqlalchemy import select, func
from app.extensions import db
from app.models.business import Business, BusinessStatus, BusinessType
from app.repositories.base_repository import BaseRepository


class BusinessRepository(BaseRepository[Business]):
    model = Business

    # ── Single business lookups ───────────────────────────────────────────────

    def get_active_for_user(self, user_id: int) -> Business | None:
        """The user's current active business — most common dashboard query."""
        return db.session.execute(
            select(Business).where(
                Business.owner_id == user_id,
                Business.status == BusinessStatus.ACTIVE,
            )
        ).scalar_one_or_none()

    def get_with_type(self, business_id: int) -> Business | None:
        """Eager-load business_type to avoid N+1 on type display."""
        from sqlalchemy.orm import joinedload
        return db.session.execute(
            select(Business)
            .options(joinedload(Business.business_type))
            .where(Business.id == business_id)
        ).scalar_one_or_none()

    # ── Collection queries ────────────────────────────────────────────────────

    def get_all_for_user(self, user_id: int) -> list[Business]:
        """All businesses ever owned by a user — history view."""
        return db.session.execute(
            select(Business)
            .where(Business.owner_id == user_id)
            .order_by(Business.created_at.desc())
        ).scalars().all()

    def get_active_businesses(self, page: int = 1, per_page: int = 20):
        """All active businesses — for admin leaderboard."""
        return db.paginate(
            select(Business)
            .where(Business.status == BusinessStatus.ACTIVE)
            .order_by(Business.net_worth.desc()),
            page=page,
            per_page=per_page,
            error_out=False,
        )

    def get_leaderboard(self, limit: int = 10) -> list[Business]:
        """Top businesses by net worth — for market dashboard."""
        return db.session.execute(
            select(Business)
            .where(Business.status == BusinessStatus.ACTIVE)
            .order_by(Business.net_worth.desc())
            .limit(limit)
        ).scalars().all()

    # ── Aggregate stats ───────────────────────────────────────────────────────

    def count_active(self) -> int:
        return db.session.execute(
            select(func.count(Business.id))
            .where(Business.status == BusinessStatus.ACTIVE)
        ).scalar_one()

    def count_bankrupt(self) -> int:
        return db.session.execute(
            select(func.count(Business.id))
            .where(Business.status == BusinessStatus.BANKRUPT)
        ).scalar_one()

    def update_financial_snapshot(
        self,
        business_id: int,
        cash: float,
        net_worth: float,
        total_assets: float,
        total_liabilities: float,
        reputation_score: float,
        market_share_pct: float,
        employee_count: int,
    ) -> None:
        """
        Bulk-update the denormalized financial columns on Business.
        Called by finance_engine at month-end.
        Uses a direct UPDATE to avoid loading the full object.
        """
        db.session.execute(
            db.update(Business)
            .where(Business.id == business_id)
            .values(
                current_cash=cash,
                net_worth=net_worth,
                total_assets=total_assets,
                total_liabilities=total_liabilities,
                reputation_score=reputation_score,
                market_share_pct=market_share_pct,
                employee_count=employee_count,
            )
        )


class BusinessTypeRepository(BaseRepository[BusinessType]):
    model = BusinessType

    def get_all_active(self) -> list[BusinessType]:
        return db.session.execute(
            select(BusinessType).order_by(BusinessType.name)
        ).scalars().all()

    def get_by_name(self, name: str) -> BusinessType | None:
        return db.session.execute(
            select(BusinessType).where(BusinessType.name == name)
        ).scalar_one_or_none()