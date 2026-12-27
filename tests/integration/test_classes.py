"""
tests/integration/test_classes.py

Students join a teacher's class with its code. Each teacher sees only their own.
"""

import pytest
from flask import g

from app.models.game import GameResult, GAME_DAYS
from app.models.user import User, UserRole


def _log_in(client, user):
    # The app fixture keeps one app context open, so forget who was logged in before.
    g.pop("_login_user", None)
    with client.session_transaction() as sess:
        sess.clear()
        sess["_user_id"] = str(user.id)
        sess["_fresh"] = True


def _user(db_session, name, role=UserRole.PLAYER, teacher=None):
    user = User(email=f"{name}@example.com", username=name, display_name=name.title(), role=role, teacher=teacher)
    user.set_password("Password123!")
    if role != UserRole.PLAYER:
        user.ensure_class_code()
    db_session.add(user)
    db_session.commit()
    return user


def _played(db_session, user, final_cash):
    db_session.add(GameResult(
        user_id=user.id, product="puffpuff", seed=user.id, start_cash=20000, final_cash=final_cash,
        profit=final_cash - 20000, game_days=GAME_DAYS, days_played=GAME_DAYS, went_bust=False,
        grade="A", badges=[], days=[],
    ))
    db_session.commit()


@pytest.fixture
def two_classes(db_session):
    """Two teachers with one student each, and a student with no class."""
    obi, bello = (_user(db_session, n, UserRole.TEACHER) for n in ("obi", "bello"))
    people = {
        "obi": obi, "bello": bello,
        "ada": _user(db_session, "ada", teacher=obi),
        "tunde": _user(db_session, "tunde", teacher=bello),
        "zainab": _user(db_session, "zainab"),
    }
    for i, name in enumerate(("ada", "tunde", "zainab")):
        _played(db_session, people[name], 30000 + i)
    return people


def _page(client, user, url="/game/class"):
    _log_in(client, user)
    return client.get(url).get_data(as_text=True)


def _board(client, user):
    _log_in(client, user)
    return {e["name"] for e in client.get("/game/api/leaderboard").get_json()["entries"]}


def test_teachers_see_only_their_own_students(client, two_classes):
    page = _page(client, two_classes["obi"])
    assert "Ada" in page and "₦30,000" in page
    assert "Tunde" not in page and "Zainab" not in page
    # ?show= is for admins, and does nothing for a teacher
    assert "Tunde" not in _page(client, two_classes["obi"], "/game/class?show=everyone")


def test_admins_see_everyone_or_just_their_class(client, db_session, two_classes):
    admin = _user(db_session, "boss", UserRole.ADMIN)
    two_classes["zainab"].teacher = admin
    db_session.commit()
    everyone = _page(client, admin)
    assert all(name in everyone for name in ("Ada", "Tunde", "Zainab"))
    mine = _page(client, admin, "/game/class?show=mine")
    assert "Zainab" in mine and "Tunde" not in mine


def test_the_leaderboard_stays_inside_the_class(client, two_classes):
    assert _board(client, two_classes["ada"]) == {"Ada"}
    assert _board(client, two_classes["obi"]) == {"Ada"}
    assert _board(client, two_classes["zainab"]) == {"Zainab"}


def test_an_existing_teacher_gets_a_code_that_stays(client, db_session, sample_teacher):
    _page(client, sample_teacher)
    code = sample_teacher.class_code
    assert len(code) == 6
    assert code in _page(client, sample_teacher)


def test_a_student_joins_changes_and_leaves(client, db_session, two_classes):
    zainab = two_classes["zainab"]
    _log_in(client, zainab)
    code = two_classes["obi"].class_code
    client.post("/game/class/join", data={"class_code": f" {code[:3].lower()}-{code[3:].lower()} "})
    assert zainab.teacher is two_classes["obi"]
    assert "Obi" in client.get("/auth/profile").get_data(as_text=True)
    client.post("/game/class/join", data={"class_code": two_classes["bello"].class_code})
    assert zainab.teacher is two_classes["bello"]
    client.post("/game/class/leave")
    assert zainab.teacher is None


def test_wrong_codes_and_teachers_do_not_join(client, two_classes):
    _log_in(client, two_classes["zainab"])
    for code in ("", "NOPE22"):
        client.post("/game/class/join", data={"class_code": code})
    assert two_classes["zainab"].teacher is None
    _log_in(client, two_classes["obi"])
    client.post("/game/class/join", data={"class_code": two_classes["bello"].class_code})
    assert two_classes["obi"].teacher is None


def test_joining_while_creating_an_account(client, db_session, two_classes):
    g.pop("_login_user", None)
    form = {"display_name": "Emeka", "username": "emeka", "email": "emeka@example.com",
            "password": "Password123!", "password2": "Password123!", "account_type": "student"}
    response = client.post("/auth/register", data={**form, "class_code": "NOPE22"})
    assert "find that class" in response.get_data(as_text=True)
    assert db_session.query(User).filter_by(username="emeka").count() == 0

    client.post("/auth/register", data={**form, "class_code": two_classes["obi"].class_code})
    assert db_session.query(User).filter_by(username="emeka").one().teacher is two_classes["obi"]


def test_a_teacher_removes_only_their_own_students(client, two_classes):
    _log_in(client, two_classes["obi"])
    assert client.post(f"/game/class/remove/{two_classes['tunde'].id}").status_code == 404
    assert two_classes["tunde"].teacher is two_classes["bello"]
    client.post(f"/game/class/remove/{two_classes['ada'].id}")
    assert two_classes["ada"].teacher is None


def test_students_cannot_remove_anyone(client, two_classes):
    _log_in(client, two_classes["zainab"])
    assert client.post(f"/game/class/remove/{two_classes['ada'].id}").status_code == 404


def test_a_teacher_who_becomes_a_student_loses_the_class(client, db_session, two_classes):
    code = two_classes["obi"].class_code
    two_classes["obi"].set_role(UserRole.PLAYER)
    db_session.commit()
    db_session.refresh(two_classes["ada"])
    assert two_classes["ada"].teacher is None
    assert User.teacher_with_code(code) is None
