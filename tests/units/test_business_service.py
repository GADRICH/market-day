"""
tests/unit/test_business_service.py

Unit tests for BusinessService — Milestone 2.
"""

import pytest
from app.services.business_service import BusinessService
from app.models.business import BusinessStatus
from app.exceptions import (
    BusinessAlreadyExistsError,
    BusinessNotFoundError,
)


@pytest.fixture
def service():
    return BusinessService()


class TestFoundBusiness:

    def test_found_creates_business(
        self, service, db_session, sample_user
    ):
        from app.models.business import BusinessType
        from sqlalchemy import select
        bt = db_session.execute(
            select(BusinessType).limit(1)
        ).scalar_one()

        biz = service.found_business(
            user_id=sample_user.id,
            name="My First Business",
            business_type_id=bt.id,
        )
        assert biz.id is not None
        assert biz.name == "My First Business"
        assert biz.owner_id == sample_user.id
        assert biz.status == BusinessStatus.ACTIVE

    def test_found_creates_month_1(
        self, service, db_session, sample_user
    ):
        from app.models.business import BusinessType
        from app.models.simulation import SimulationMonth
        from sqlalchemy import select

        bt = db_session.execute(select(BusinessType).limit(1)).scalar_one()
        biz = service.found_business(
            user_id=sample_user.id,
            name="Test Biz",
            business_type_id=bt.id,
        )
        month = db_session.execute(
            select(SimulationMonth).where(
                SimulationMonth.business_id == biz.id,
                SimulationMonth.month_number == 1,
            )
        ).scalar_one_or_none()
        assert month is not None

    def test_found_second_business_raises(
        self, service, db_session, sample_user, sample_business
    ):
        with pytest.raises(BusinessAlreadyExistsError):
            service.found_business(
                user_id=sample_user.id,
                name="Second Business",
                business_type_id=sample_business.business_type_id,
            )

    def test_found_invalid_type_raises(
        self, service, db_session, sample_user
    ):
        with pytest.raises(BusinessNotFoundError):
            service.found_business(
                user_id=sample_user.id,
                name="Bad Type",
                business_type_id=999_999,
            )

    def test_starting_capital_defaults_to_midpoint(
        self, service, db_session, sample_user
    ):
        from app.models.business import BusinessType
        from sqlalchemy import select

        bt = db_session.execute(select(BusinessType).limit(1)).scalar_one()
        biz = service.found_business(
            user_id=sample_user.id,
            name="Midpoint Biz",
            business_type_id=bt.id,
        )
        expected_midpoint = (
            float(bt.min_starting_capital) + float(bt.max_starting_capital)
        ) / 2
        assert abs(float(biz.current_cash) - expected_midpoint) < 1.0

    def test_starting_capital_clamped_to_range(
        self, service, db_session, sample_user
    ):
        from app.models.business import BusinessType
        from sqlalchemy import select

        bt = db_session.execute(select(BusinessType).limit(1)).scalar_one()
        # Request capital far above the max
        biz = service.found_business(
            user_id=sample_user.id,
            name="Clamped Biz",
            business_type_id=bt.id,
            starting_capital=999_999_999,
        )
        assert float(biz.current_cash) <= float(bt.max_starting_capital)


class TestCheckBankruptcy:

    def test_no_bankruptcy_on_first_loss(
        self, service, db_session, sample_business
    ):
        sample_business.current_cash = -1
        sample_business.consecutive_loss_months = 0
        went_bankrupt = service.check_bankruptcy(sample_business)
        assert went_bankrupt is False
        assert sample_business.consecutive_loss_months == 1

    def test_bankruptcy_after_threshold_reached(
        self, service, db_session, sample_business, app
    ):
        threshold = app.config["SIM_BANKRUPTCY_LOSS_MONTHS"]
        sample_business.current_cash = -1
        sample_business.consecutive_loss_months = threshold - 1

        went_bankrupt = service.check_bankruptcy(sample_business)
        assert went_bankrupt is True
        assert sample_business.status == BusinessStatus.BANKRUPT

    def test_positive_cash_resets_loss_counter(
        self, service, db_session, sample_business
    ):
        sample_business.current_cash = 500_000
        sample_business.consecutive_loss_months = 2

        went_bankrupt = service.check_bankruptcy(sample_business)
        assert went_bankrupt is False
        assert sample_business.consecutive_loss_months == 0


class TestAdvanceMonth:

    def test_advance_increments_month(
        self, service, db_session, sample_business
    ):
        assert sample_business.current_month == 1
        service.advance_month(sample_business)
        assert sample_business.current_month == 2

    def test_advance_creates_next_sim_month(
        self, service, db_session, sample_business
    ):
        from app.models.simulation import SimulationMonth
        from sqlalchemy import select

        service.advance_month(sample_business)
        db_session.flush()

        month_2 = db_session.execute(
            select(SimulationMonth).where(
                SimulationMonth.business_id == sample_business.id,
                SimulationMonth.month_number == 2,
            )
        ).scalar_one_or_none()
        assert month_2 is not None