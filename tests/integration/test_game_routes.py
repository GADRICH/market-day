"""Strefia: game page, saving results, leaderboard, history and teacher view."""

import re
import time
from types import SimpleNamespace

import pytest
from app.models.game import GameResult, GAME_DAYS
from app.models.user import User, UserRole
from app.models.reporting import Notification, NotificationType


def _game(seed=1, **overrides):
    """
    A finished game as the browser sends it: decisions only. Selling puff-puff at
    ₦110 and buying 60 packs a day ends with ₦25,330 on seed 1, ₦26,520 on seed 2
    and ₦27,360 on seed 5.
    """
    data = {
        "product": "puffpuff",
        "seed": seed,
        "days": [{"price": 110, "bought": 60, "upgrades": []} for _ in range(GAME_DAYS)],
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


def _join(student, teacher):
    """Put a student in this teacher's class."""
    student.teacher = teacher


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
    resp = authenticated_client.post("/game/api/results", json=_game())
    assert resp.status_code == 201
    saved = db_session.get(GameResult, resp.get_json()["id"])
    assert saved.user_id == sample_user.id
    assert saved.final_cash == 25330
    assert saved.profit == 5330
    assert saved.grade == "C"
    assert saved.went_bust is False
    assert [d["day"] for d in saved.days] == list(range(1, GAME_DAYS + 1))
    assert "survivor" in saved.badges
    assert "surplus" in saved.concepts


def test_made_up_scores_are_ignored(authenticated_client, db_session):
    resp = authenticated_client.post(
        "/game/api/results", json=_game(final_cash=999_999_999, grade="A", badges=["doubled"])
    )
    saved = db_session.get(GameResult, resp.get_json()["id"])
    assert (saved.final_cash, saved.grade) == (25330, "C")
    assert "doubled" not in saved.badges


_DAY = {"price": 110, "bought": 60, "upgrades": []}


@pytest.mark.parametrize("bad", [
    {"product": "rockets"},
    {"seed": None},
    {"seed": "lots"},
    {"seed": 1e999},
    {"days": "not a list"},
    {"days": []},
    {"days": [{"price": "abc", "bought": 1, "upgrades": []}]},
    {"days": [{"price": 110, "bought": 60}] * GAME_DAYS},           # upgrades missing
    {"days": [_DAY] * (GAME_DAYS - 1)},                                   # unfinished
    {"days": [_DAY] * (GAME_DAYS + 1)},                                   # too long
    {"days": [{**_DAY, "bought": 100_000}] + [_DAY] * (GAME_DAYS - 1)},   # could not afford it
    {"days": [{**_DAY, "price": 111}] + [_DAY] * (GAME_DAYS - 1)},        # not a price the game allows
    {"days": [{**_DAY, "guess": "banana"}] + [_DAY] * (GAME_DAYS - 1)},
    {"days": [{**_DAY, "guess": 5}] + [_DAY] * (GAME_DAYS - 1)},
    {"quiz": [0, 0]},                                        # not the questions that were asked
    {"quiz": "all correct"},
    {"days": [{**_DAY, "upgrades": ["money_printer"]}] + [_DAY] * (GAME_DAYS - 1)},
])
def test_save_result_rejects_games_that_never_happened(authenticated_client, db_session, bad):
    resp = authenticated_client.post("/game/api/results", json=_game(**bad))
    assert resp.status_code == 400
    assert "error" in resp.get_json()
    assert db_session.query(GameResult).count() == 0


def test_answers_are_marked_on_the_server_and_only_once(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    days = [{**_DAY, "guess": "none"}] + [_DAY] * (GAME_DAYS - 1)
    client.post("/game/api/results", json=_game(days=days))
    saved = db_session.query(GameResult).one()
    assert saved.quiz is None
    assert len(saved.guesses) == 1

    # Another game with the same seed can't add its answers to this one
    client.post("/game/api/results", json=_game(quiz=[0, 0, 0, 0, 0]))
    assert db_session.query(GameResult).one().quiz is None

    client.post("/game/api/results", json=_game(days=days, quiz=[0, 0, 0, 0, 0]))
    marks = db_session.query(GameResult).one().quiz
    assert len(marks) == 5 and all(set(m) == {"concept", "right"} for m in marks)
    right = sum(m["right"] for m in marks)

    client.post("/game/api/results", json=_game(days=days, quiz=[1, 1, 1, 1, 1]))
    assert db_session.query(GameResult).one().quiz == marks

    assert f"{right} of 5" in client.get("/game/history").get_data(as_text=True)
    _login(client, sample_teacher)
    html = client.get("/game/class").get_data(as_text=True)
    assert "What to teach next" in html
    assert f"Questions at the end: {right} of 5 right" in html


def test_saving_the_same_game_twice_keeps_one_result(authenticated_client, db_session):
    first = authenticated_client.post("/game/api/results", json=_game())
    again = authenticated_client.post("/game/api/results", json=_game())
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.get_json()["id"] == first.get_json()["id"]
    assert db_session.query(GameResult).count() == 1


def test_game_saves_after_the_page_was_open_for_hours(app, client, sample_user, monkeypatch):
    monkeypatch.setitem(app.config, "WTF_CSRF_ENABLED", True)
    _login(client, sample_user)
    html = client.get("/play").get_data(as_text=True)
    token = re.search(r'data-csrf="([^"]+)"', html).group(1)
    assert client.post("/game/api/results", json=_game()).status_code == 400  # still protected
    # Move only the token checker's clock, so database connections don't expire too.
    later = time.time() + 5 * 3600
    monkeypatch.setattr("itsdangerous.timed.time", SimpleNamespace(time=lambda: later))
    resp = client.post("/game/api/results", json=_game(), headers={"X-CSRFToken": token})
    assert resp.status_code == 201


def test_saving_requires_login(client):
    resp = client.post("/game/api/results", json=_game())
    assert resp.status_code == 302


def test_leaderboard_shows_best_game_per_student(client, db_session, sample_user):
    other = _make_user(db_session, "ngozi")
    _login(client, other)
    client.post("/game/api/results", json=_game(seed=2))
    client.post("/game/api/results", json=_game(seed=5))
    _login(client, sample_user)
    client.post("/game/api/results", json=_game(seed=1))

    data = client.get("/game/api/leaderboard").get_json()
    entries = data["entries"]
    assert [e["final_cash"] for e in entries] == [27360, 25330]
    assert entries[0]["name"] == "Ngozi"
    assert entries[1]["is_you"] is True
    assert data["your_games"] == 1


def _unsold_chargers(seed=1):
    """Two chargers bought on the last day, at a price nobody pays."""
    days = [{"price": 8000, "bought": 0, "upgrades": []} for _ in range(GAME_DAYS)]
    days[-1]["bought"] = 2
    return _game(product="chargers", seed=seed, days=days)


def test_unsold_chargers_count_towards_the_score(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    client.post("/game/api/results", json=_unsold_chargers())
    saved = db_session.query(GameResult).one()
    assert saved.stock_value == 2 * saved.days[-1]["wholesale"]
    assert saved.total == saved.final_cash + saved.stock_value == 20000 - 7 * 2500
    assert saved.profit == -7 * 2500

    entries = client.get("/game/api/leaderboard").get_json()["entries"]
    assert [e["total"] for e in entries] == [2500]
    receipt = client.get("/game/history").get_data(as_text=True)
    assert "Unsold chargers" in receipt and "₦2,500" in receipt
    _login(client, sample_teacher)
    assert "₦2,500" in client.get("/game/class").get_data(as_text=True)


def test_leaderboard_ranks_by_cash_and_unsold_chargers(client, db_session, sample_user):
    other = _make_user(db_session, "ngozi")
    for user, cash, stock in ((sample_user, 30_000, 0), (other, 28_000, 5_000)):
        db_session.add(GameResult(
            user_id=user.id, product="chargers", seed=7, start_cash=20000, final_cash=cash, stock_value=stock,
            profit=cash + stock - 20000, game_days=GAME_DAYS, days_played=GAME_DAYS, grade="B", badges=[], days=[],
        ))
    db_session.commit()
    _login(client, sample_user)
    entries = client.get("/game/api/leaderboard").get_json()["entries"]
    assert [(e["name"], e["total"]) for e in entries] == [("Ngozi", 33_000), ("Test Player", 30_000)]


def _old_game(db_session, user, final_cash):
    """A game saved before December 2026, when games lasted 12 days."""
    db_session.add(GameResult(
        user_id=user.id, product="puffpuff", seed=99, start_cash=20000, final_cash=final_cash,
        profit=final_cash - 20000, game_days=12, days_played=12, went_bust=False, grade="A", badges=[], days=[],
    ))
    db_session.commit()


def test_games_of_the_old_length_are_ranked_separately(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    other = _make_user(db_session, "ngozi")
    _join(other, sample_teacher)
    _old_game(db_session, other, 88_880)
    _login(client, sample_user)
    client.post("/game/api/results", json=_game())
    assert db_session.query(GameResult).filter_by(user_id=sample_user.id).one().game_days == GAME_DAYS

    data = client.get("/game/api/leaderboard").get_json()
    assert [e["name"] for e in data["entries"]] == ["Test Player"]
    assert [(e["name"], e["final_cash"]) for e in data["old_entries"]] == [("Ngozi", 88_880)]

    _login(client, sample_teacher)
    html = client.get("/game/class").get_data(as_text=True)
    board, old_board = html.split("Best scores from the older 12-day game")
    assert "₦88,880" not in board
    assert "₦88,880" in old_board
    assert "Haven't started" not in html  # an old game still counts as having played


def test_history_ranks_best_finish_by_todays_games(client, db_session, sample_user):
    _old_game(db_session, sample_user, 88_880)
    _login(client, sample_user)
    assert "Best finish (12-day game)" in client.get("/game/history").get_data(as_text=True)
    client.post("/game/api/results", json=_game())
    html = client.get("/game/history").get_data(as_text=True)
    assert "Best finish</dt>" in html
    assert "12 of 12" in html


def test_history_lists_my_games(authenticated_client):
    authenticated_client.post("/game/api/results", json=_game())
    html = authenticated_client.get("/game/history").get_data(as_text=True)
    assert "₦25,330" in html
    assert "Surplus" in html


def test_class_view_is_for_teachers_only(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    client.post("/game/api/results", json=_game())
    assert client.get("/game/class").status_code == 403

    _login(client, sample_teacher)
    html = client.get("/game/class").get_data(as_text=True)
    assert "Test Player" in html
    assert "₦25,330" in html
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
    client.post("/game/api/results", json=_game())
    _login(client, admin)
    assert client.get("/admin/").status_code == 200
    html = client.get("/admin/games").get_data(as_text=True)
    assert "Test Player" in html


def test_week_two_opens_after_finishing_week_one(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    assert 'data-open-week="1"' in client.get("/play").get_data(as_text=True)
    _old_game(db_session, sample_user, 90000)  # a 12-day game doesn't open it
    assert 'data-open-week="1"' in client.get("/play").get_data(as_text=True)
    client.post("/game/api/results", json=_game())
    assert 'data-open-week="2"' in client.get("/play").get_data(as_text=True)
    client.post("/game/api/results", json=_game(week=2))
    assert 'data-open-week="3"' in client.get("/play").get_data(as_text=True)
    _login(client, sample_teacher)
    assert 'data-open-week="4"' in client.get("/play").get_data(as_text=True)


def test_week_two_games_are_ranked_separately(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    client.post("/game/api/results", json=_game())
    resp = client.post("/game/api/results", json=_game(week=2))  # the same seed is a different game
    assert resp.status_code == 201
    second = db_session.get(GameResult, resp.get_json()["id"])
    assert second.week == 2
    assert {"elasticity", "price_ceiling", "tax"} <= set(second.concepts)

    first_board = client.get("/game/api/leaderboard").get_json()["entries"]
    second_board = client.get("/game/api/leaderboard?week=2").get_json()["entries"]
    assert [e["final_cash"] for e in first_board] == [25330]
    assert [e["final_cash"] for e in second_board] == [second.final_cash]

    assert "Best finish, Week 2" in client.get("/game/history").get_data(as_text=True)
    _login(client, sample_teacher)
    assert "Week 2: Prices and the government" in client.get("/game/class").get_data(as_text=True)


def test_week_three_replays_helpers_and_offers(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    days = [{"price": 105, "bought": 50, "upgrades": [], "helpers": 1, "deal": False} for _ in range(GAME_DAYS)]
    resp = client.post("/game/api/results", json=_game(week=3, days=days))
    assert resp.status_code == 201
    saved = db_session.get(GameResult, resp.get_json()["id"])
    assert (saved.week, saved.start_cash) == (3, 10000)
    assert {"diminishing_returns", "credit", "scale", "opportunity_cost", "insurance", "advertising"} <= set(saved.concepts)

    # Nothing is on offer on day 1, and nobody can hire nine helpers.
    for lie in ({"deal": True}, {"helpers": 9}):
        assert client.post("/game/api/results", json=_game(seed=2, week=3, days=[{**days[0], **lie}, *days[1:]])).status_code == 400

    assert "Best finish, Week" not in client.get("/game/history").get_data(as_text=True)  # only one week played
    _login(client, sample_teacher)
    assert "Week 3: Growing a business" in client.get("/game/class").get_data(as_text=True)


def test_week_four_shows_the_wider_economy(client, db_session, sample_user, sample_teacher):
    _join(sample_user, sample_teacher)
    _login(client, sample_user)
    resp = client.post("/game/api/results", json=_game(week=4))
    assert resp.status_code == 201
    saved = db_session.get(GameResult, resp.get_json()["id"])
    assert {"growth", "inflation", "exchange_rate", "interest_rates", "unemployment", "fiscal_policy", "trade"} <= set(saved.concepts)
    assert 'data-open-week="4"' in client.get("/play").get_data(as_text=True)  # the last week there is
    _login(client, sample_teacher)
    assert "Week 4: The wider economy" in client.get("/game/class").get_data(as_text=True)


def test_there_is_no_week_five(authenticated_client):
    assert authenticated_client.post("/game/api/results", json=_game(week=5)).status_code == 400
