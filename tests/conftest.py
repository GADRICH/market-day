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
        yield app
        _db.drop_all()


@pytest.fixture(scope="function")
def db_session(app):
    """
    Provide a clean database session for each test.

    SQLite's in-memory database uses StaticPool under Flask-SQLAlchemy,
    meaning every "connection" shares the same underlying memory store —
    SAVEPOINT/rollback-based isolation doesn't reliably undo commits in
    this mode the way it would against a real Postgres server. Instead,
    every table is truncated after each test, which is simple, fast
    enough for an in-memory DB, and works regardless of how many times
    application code calls db.session.commit() internally.
    """
    with app.app_context():
        yield _db.session

        _db.session.rollback()
        # Delete all rows from every table, in reverse dependency order,
        # so foreign key constraints never block a delete.
        for table in reversed(_db.metadata.sorted_tables):
            _db.session.execute(table.delete())
        _db.session.commit()


@pytest.fixture(scope="function")
def client(app, db_session):
    """
    Flask test client — use for route/integration tests.
    Depends on db_session so every HTTP-level test also runs inside
    the same rollback-safe transaction boundary as service-level tests.
    """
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
def authenticated_client(client, sample_user):
    """A test client with sample_user already logged in."""
    with client.session_transaction() as sess:
        sess["_user_id"] = str(sample_user.id)
        sess["_fresh"] = True
    return client
