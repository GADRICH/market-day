"""Market Day: game page, saving results, leaderboard, history and teacher view."""

import pytest
from app.models.game import GameResult
from app.models.user import User, UserRole
from app.models.reporting import Notification, NotificationType


def _result(**overrides):
    data = {
        "product": "puffpuff",
        "seed": 12345,
        "start_cash": 20000,
        "final_cash": 31500,
        "days_played": 12,
        "went_bust": False,
        "grade": "C",
        "badges": ["first_profit", "survivor"],
        "days": [
            {"day": d, "price": 110, "bought": 60, "sold": 55, "spoiled": 5, "wholesale": 60,
             "profit": 900, "cash": 20000 + d * 900, "events": [], "concepts": ["profit", "surplus"]}
            for d in range(1, 13)
        ],
    }
    data.update(overrides)
    return data


def _login(client, user):
    # The test app keeps one app context open for the whole session, so Flask-Login's
    # per-request user cache on `g` would otherwise survive a switch of user.
    from flask import g
    g.pop("_login_user", None)
    with client.session_transaction() as sess:
        sess["_user_id"] = str(user.id)
        sess["_fresh"] = True


def _make_user(db_session, name, role=UserRole.PLAYER):
    u = User(email=f"{name}@example.com", username=name, display_name=name.title(), role=role, is_active=True)
    u.set_password("Password123!")
    db_session.add(u)
    db_session.flush()
    return u


def test_play_page_mounts_the_game(authenticated_client):
    html = authenticated_client.get("/play").get_data(as_text=True)
    assert 'id="market-day-root"' in html
    assert "game/game.js" in html
    assert 'data-save-url="/game/api/results"' in html
    assert 'data-leaderboard-url="/game/api/leaderboard"' in html


def test_save_result_stores_the_game(authenticated_client, sample_user, db_session):
    resp = authenticated_client.post("/game/api/results", json=_result())
    assert resp.status_code == 201
    saved = db_session.get(GameResult, resp.get_json()["id"])
    assert saved.user_id == sample_user.id
    assert saved.profit == 11500
    assert len(saved.days) == 12
    assert saved.concepts == ["profit", "surplus"]


@pytest.mark.parametrize("bad", [
    {"product": "rockets"},
    {"grade": "Z"},
    {"final_cash": "lots"},
    {"days_played": 0},
    {"days": "not a list"},
    {"days": [{"day": 1, "price": "abc"}]},
])
def test_save_result_rejects_bad_data(authenticated_client, bad):
    resp = authenticated_client.post("/game/api/results", json=_result(**bad))
    assert resp.status_code == 400


def test_unknown_concepts_are_dropped(authenticated_client, db_session):
    days = [{"day": 1, "price": 1, "bought": 1, "sold": 1, "spoiled": 0, "wholesale": 1, "profit": 0, "cash": 1,
             "events": [], "concepts": ["demand", "<script>"]}]
    resp = authenticated_client.post("/game/api/results", json=_result(days=days, days_played=1))
    assert db_session.get(GameResult, resp.get_json()["id"]).concepts == ["demand"]


def test_saving_requires_login(client):
    resp = client.post("/game/api/results", json=_result())
    assert resp.status_code == 302


def test_leaderboard_shows_best_game_per_student(client, db_session, sample_user):
    other = _make_user(db_session, "ngozi")
    _login(client, other)
    client.post("/game/api/results", json=_result(final_cash=50000, grade="A"))
    client.post("/game/api/results", json=_result(final_cash=25000, grade="D"))
    _login(client, sample_user)
    client.post("/game/api/results", json=_result(final_cash=30000))

    data = client.get("/game/api/leaderboard").get_json()
    entries = data["entries"]
    assert [e["final_cash"] for e in entries] == [50000, 30000]
    assert entries[0]["name"] == "Ngozi"
    assert entries[1]["is_you"] is True
    assert data["your_games"] == 1


def test_history_lists_my_games(authenticated_client):
    authenticated_client.post("/game/api/results", json=_result())
    html = authenticated_client.get("/game/history").get_data(as_text=True)
    assert "₦31,500" in html
    assert "Surplus" in html


def test_class_view_is_for_teachers_only(client, db_session, sample_user, sample_teacher):
    _login(client, sample_user)
    client.post("/game/api/results", json=_result())
    assert client.get("/game/class").status_code == 403

    _login(client, sample_teacher)
    html = client.get("/game/class").get_data(as_text=True)
    assert "Test Player" in html
    assert "₦31,500" in html
    # Teachers land on their class view
    assert client.get("/dashboard").headers["Location"].endswith("/game/class")


def test_notifications_page_marks_items_read(authenticated_client, sample_user, db_session):
    db_session.add(Notification(user_id=sample_user.id, notification_type=NotificationType.INFO,
                                title="Game day Friday", message="Bring your best strategy."))
    db_session.commit()
    html = authenticated_client.get("/notifications").get_data(as_text=True)
    assert "Game day Friday" in html
    assert db_session.query(Notification).filter_by(is_read=False).count() == 0


def test_admin_games_page(client, db_session, sample_user):
    admin = _make_user(db_session, "boss", role=UserRole.ADMIN)
    _login(client, sample_user)
    client.post("/game/api/results", json=_result())
    _login(client, admin)
    assert client.get("/admin/").status_code == 200
    html = client.get("/admin/games").get_data(as_text=True)
    assert "Test Player" in html
