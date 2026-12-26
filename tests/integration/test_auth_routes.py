"""
tests/integration/test_auth_routes.py

Integration tests for authentication routes.
These tests use the Flask test client — they exercise routes,
form validation, flash messages, and redirects end-to-end.
"""

import pytest


class TestLoginRoute:

    def test_login_page_renders(self, client):
        response = client.get("/auth/login")
        assert response.status_code == 200
        assert b"Sign in" in response.data

    def test_login_redirects_authenticated_user(self, authenticated_client):
        response = authenticated_client.get("/auth/login", follow_redirects=False)
        assert response.status_code == 302
        assert "/auth/login" not in response.headers["Location"]

    def test_login_with_valid_credentials(self, client, sample_user):
        response = client.post(
            "/auth/login",
            data={
                "email": "testplayer@example.com",
                "password": "SecurePassword123!",
                "remember": False,
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        # Students land straight in the Market Day game
        assert b'id="market-day-root"' in response.data

    def test_login_with_wrong_password(self, client, sample_user):
        response = client.post(
            "/auth/login",
            data={
                "email": "testplayer@example.com",
                "password": "WrongPassword!",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"Invalid email or password" in response.data

    def test_login_with_unknown_email(self, client):
        response = client.post(
            "/auth/login",
            data={
                "email": "nobody@nowhere.com",
                "password": "whatever",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"Invalid email or password" in response.data

    def test_login_with_empty_form(self, client):
        response = client.post(
            "/auth/login",
            data={"email": "", "password": ""},
            follow_redirects=True,
        )
        assert response.status_code == 200
        # Should show validation errors — not crash
        assert b"required" in response.data.lower()

    @pytest.mark.parametrize("target, expected", [
        ("/game/history", "/game/history"),
        ("//evil.example", "/dashboard"),
        ("/\\evil.example", "/dashboard"),
        ("/\t/evil.example", "/dashboard"),
        ("https://evil.example", "/dashboard"),
    ])
    def test_login_only_redirects_within_the_site(self, client, sample_user, target, expected):
        response = client.post(
            "/auth/login",
            query_string={"next": target},
            data={"email": "testplayer@example.com", "password": "SecurePassword123!"},
        )
        assert response.status_code == 302
        assert response.headers["Location"] == expected


class TestRegisterRoute:

    def test_register_page_renders(self, client):
        response = client.get("/auth/register")
        assert response.status_code == 200
        assert b"Create account" in response.data

    def test_register_with_valid_data(self, client, db_session):
        response = client.post(
            "/auth/register",
            data={
                "display_name": "New Player",
                "username": "newplayer1",
                "email": "newplayer@example.com",
                "password": "Password123!",
                "password2": "Password123!",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        # New students go straight to the game
        assert b'id="market-day-root"' in response.data

    def test_register_with_duplicate_email(self, client, sample_user):
        response = client.post(
            "/auth/register",
            data={
                "display_name": "Duplicate",
                "username": "duplicate1",
                "email": "testplayer@example.com",   # already registered
                "password": "Password123!",
                "password2": "Password123!",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"already exists" in response.data

    def test_register_with_duplicate_username(self, client, sample_user):
        response = client.post(
            "/auth/register",
            data={
                "display_name": "Another Player",
                "username": "testplayer",   # already taken
                "email": "another@example.com",
                "password": "Password123!",
                "password2": "Password123!",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"already taken" in response.data

    def test_register_with_password_mismatch(self, client):
        response = client.post(
            "/auth/register",
            data={
                "display_name": "Test",
                "username": "mismatch_user",
                "email": "mismatch@example.com",
                "password": "Password123!",
                "password2": "DifferentPassword!",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"do not match" in response.data

    def test_register_with_short_password(self, client):
        response = client.post(
            "/auth/register",
            data={
                "display_name": "Test",
                "username": "shortpass",
                "email": "short@example.com",
                "password": "abc",
                "password2": "abc",
            },
            follow_redirects=True,
        )
        assert response.status_code == 200
        assert b"8 characters" in response.data


class TestLogoutRoute:

    def test_logout_redirects_to_login(self, authenticated_client):
        response = authenticated_client.get(
            "/auth/logout", follow_redirects=False
        )
        assert response.status_code == 302
        assert "login" in response.headers["Location"]

    def test_logout_requires_auth(self, client):
        response = client.get("/auth/logout", follow_redirects=False)
        assert response.status_code == 302
        assert "login" in response.headers["Location"]


class TestDashboardProtection:

    def test_dashboard_requires_login(self, client):
        for path in ("/dashboard", "/play", "/game/history"):
            response = client.get(path, follow_redirects=False)
            assert response.status_code == 302
            assert "login" in response.headers["Location"]

    def test_dashboard_accessible_when_authenticated(self, authenticated_client):
        response = authenticated_client.get("/dashboard", follow_redirects=True)
        assert response.status_code == 200
        assert b'id="market-day-root"' in response.data