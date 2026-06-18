"""
tests/conftest.py

Root pytest configuration and shared fixtures.

All test modules can import from here via standard pytest fixture injection.
Flask app is created in testing mode with an in-memory SQLite database
so tests run fast and never touch the development database.

Usage in tests:
    def test_something(client, db_session, sample_user):
        response = client.get('/auth/login')
        assert response.status_code == 200
"""

import pytest
from app import create_app
from app.extensions import db as _db
from app.models.user import User, UserRole
from app.models.business import Business, BusinessType, BusinessStatus


@pytest.fixture(scope="session")
def app():
    """
    Create a Flask application configured for testing.
    Session-scoped — one app instance for the entire test run.
    """
    app = create_app("testing")
    app.config.update({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "WTF_CSRF_ENABLED": False,
        "SERVER_NAME": "localhost",
        "SECRET_KEY": "test-secret-key-not-for-production",
        "RATELIMIT_ENABLED": False,
        "CELERY_TASK_ALWAYS_EAGER": True,   # Celery tasks run synchronously in tests
        "CELERY_TASK_EAGER_PROPAGATES": True,
    })

    with app.app_context():
        _db.create_all()
        _seed_test_data()
        yield app
        _db.drop_all()


@pytest.fixture(scope="function")
def db_session(app):
    """
    Provide a clean database session for each test.
    Uses a transaction that rolls back after each test — no data persists.
    """
    with app.app_context():
        connection = _db.engine.connect()
        transaction = connection.begin()
        _db.session.bind = connection

        yield _db.session

        _db.session.remove()
        transaction.rollback()
        connection.close()


@pytest.fixture(scope="function")
def client(app):
    """Flask test client — use for route/integration tests."""
    return app.test_client()


@pytest.fixture(scope="function")
def sample_user(db_session):
    """A registered, active player user."""
    user = User(
        email="testplayer@example.com",
        username="testplayer",
        display_name="Test Player",
        role=UserRole.PLAYER,
        is_active=True,
        is_email_verified=True,
    )
    user.set_password("SecurePassword123!")
    db_session.add(user)
    db_session.flush()
    return user


@pytest.fixture(scope="function")
def sample_teacher(db_session):
    """A teacher user for access control tests."""
    user = User(
        email="teacher@school.edu.ng",
        username="mrrichie",
        display_name="Mr Richie",
        role=UserRole.TEACHER,
        is_active=True,
        is_email_verified=True,
    )
    user.set_password("TeacherPass456!")
    db_session.add(user)
    db_session.flush()
    return user


@pytest.fixture(scope="function")
def sample_business(db_session, sample_user):
    """
    An active business owned by sample_user.
    Business type is Consumer Electronics.
    """
    biz_type = db_session.execute(
        _db.select(BusinessType).where(BusinessType.name == "Consumer Electronics")
    ).scalar_one_or_none()

    if biz_type is None:
        biz_type = BusinessType(
            name="Consumer Electronics",
            min_starting_capital=1_500_000,
            max_starting_capital=5_000_000,
            difficulty_multiplier=1.2,
            base_demand_units=1_200,
            price_elasticity=1.8,
            seasonality_factor=1.2,
        )
        db_session.add(biz_type)
        db_session.flush()

    business = Business(
        owner_id=sample_user.id,
        business_type_id=biz_type.id,
        name="Test Electronics Ltd",
        current_cash=2_000_000,
        net_worth=2_000_000,
        total_assets=2_000_000,
        total_liabilities=0,
        reputation_score=50.0,
        market_share_pct=0.0,
        employee_count=5,
        current_month=1,
        status=BusinessStatus.ACTIVE,
    )
    db_session.add(business)
    db_session.flush()
    return business


@pytest.fixture(scope="function")
def authenticated_client(client, sample_user):
    """A test client with sample_user already logged in."""
    with client.session_transaction() as sess:
        sess["_user_id"] = str(sample_user.id)
        sess["_fresh"] = True
    return client


def _seed_test_data():
    """
    Seed minimal test data required across all tests.
    Runs once at the start of the test session.
    """
    from app.models.business import BusinessType

    existing = _db.session.execute(
        _db.select(_db.func.count(BusinessType.id))
    ).scalar_one()

    if existing == 0:
        bt = BusinessType(
            name="Consumer Electronics",
            description="Test business type",
            min_starting_capital=1_500_000,
            max_starting_capital=5_000_000,
            difficulty_multiplier=1.2,
            base_demand_units=1_200,
            price_elasticity=1.8,
            seasonality_factor=1.2,
        )
        _db.session.add(bt)
        _db.session.commit()