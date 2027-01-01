"""The live chart in the back office: who is playing now, and who has dropped off."""

from datetime import datetime, timedelta, timezone

import pytest
from app.models.game import LiveGame, GAME_DAYS
from app.models.user import User, UserRole

DAY = {"price": 380, "bought": 17, "upgrades": []}


def _user(db_session, name, role=UserRole.PLAYER):
    user = User(email=f"{name}@example.com", username=name, display_name=name.title(), role=role, is_active=True)
    user.set_password("Password123!")
    db_session.add(user)
    db_session.commit()
    return user


def _as(client, user):
    from flask import g
    g.pop("_login_user", None)
    with client.session_transaction() as sess:
        sess["_user_id"] = str(user.id)
        sess["_fresh"] = True
    return client


def _report(client, user, days=0, seed=1, **more):
    body = {"product": "puffpuff", "seed": seed, "week": 1, "days": [DAY] * days, "sold": None, **more}
    return _as(client, user).post("/game/api/live", json=body)


@pytest.fixture
def boss(db_session):
    return _user(db_session, "boss", UserRole.ADMIN)


@pytest.fixture
def ada(db_session):
    return _user(db_session, "ada")


@pytest.fixture
def bola(db_session):
    return _user(db_session, "bola")


@pytest.fixture
def chart(client, boss):
    return lambda: _as(client, boss).get("/admin/live").get_json()["players"]


def _quiet_for(db_session, user, **time):
    db_session.get(LiveGame, user.id).seen_at = datetime.now(timezone.utc) - timedelta(**time)
    db_session.commit()


def test_highest_score_is_first_and_changes_with_sales(client, chart, ada, bola):
    assert _report(client, ada, days=3).status_code == 204
    _report(client, bola, days=1, sold=0)
    assert [(p["name"], p["day"]) for p in chart()] == [("Ada", 4), ("Bola", 1)]
    before = chart()[1]["score"]
    _report(client, bola, days=1, sold=2)
    assert chart()[1]["score"] == before + 2 * DAY["price"]

    _report(client, bola, days=6)
    first = chart()[0]
    assert (first["name"], first["score"], len(first["closes"])) == ("Bola", 25030, 6)


def test_made_up_scores_are_ignored(client, chart, ada):
    _report(client, ada, days=1, sold=10**6, score=10**6)
    assert chart()[0]["score"] < 25000


def test_someone_who_leaves_is_dropped_and_can_come_back(client, chart, ada, db_session):
    _report(client, ada, days=2)
    _quiet_for(db_session, ada, seconds=100)
    assert chart() == []
    _report(client, ada, days=2)
    assert len(chart()) == 1


def test_giving_up_drops_you_at_once(client, chart, ada):
    _report(client, ada, days=2)
    assert _as(client, ada).delete("/game/api/live").status_code == 204
    assert chart() == []


def test_someone_who_finished_stays_for_an_hour(client, chart, ada, db_session):
    _report(client, ada, days=GAME_DAYS)
    _quiet_for(db_session, ada, minutes=50)
    _report(client, ada, days=GAME_DAYS)  # the page is still open: this doesn't start the hour again
    _as(client, ada).delete("/game/api/live")
    (row,) = chart()
    assert (row["finished"], row["score"], row["grade"]) == (True, 26890, "C")
    _quiet_for(db_session, ada, minutes=61)
    assert chart() == []

    _report(client, ada, seed=2)  # a new game takes its place
    assert (chart()[0]["finished"], chart()[0]["grade"]) == (False, None)


@pytest.mark.parametrize("bad", [
    {"product": "rockets"}, {"seed": None}, {"week": 9}, {"days": "x"}, {"sold": -1}, {"sold": 3},
    {"days": [{**DAY, "bought": 9999}]}, {"days": [DAY] * (GAME_DAYS + 1)},
])
def test_bad_reports_are_refused(client, chart, ada, bad):
    body = {"product": "puffpuff", "seed": 1, "week": 1, "days": [], "sold": None, **bad}
    assert _as(client, ada).post("/game/api/live", json=body).status_code == 400
    assert chart() == []


def test_only_admins_can_watch(client, ada, db_session):
    assert _as(client, ada).get("/admin/live").status_code == 403
    assert _as(client, _user(db_session, "teach", UserRole.TEACHER)).get("/admin/live").status_code == 403


def test_dashboard_and_game_page_are_connected(client, boss, ada):
    assert 'data-live-chart="/admin/live"' in _as(client, boss).get("/admin/").text
    assert 'data-live-url="/game/api/live"' in _as(client, ada).get("/play").text
