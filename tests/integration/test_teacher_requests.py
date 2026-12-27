"""
tests/integration/test_teacher_requests.py

Signing up as a teacher only asks for the role. An admin has to approve it.
"""

import pytest
from flask import g

from app.models.reporting import Notification
from app.models.user import User, UserRole

SIGN_UP = {
    "display_name": "Mrs Obi",
    "username": "mrs_obi",
    "email": "obi@school.example",
    "password": "Password123!",
    "password2": "Password123!",
}


def _log_in(client, user):
    # The app fixture keeps one app context open, so forget who was logged in before.
    g.pop("_login_user", None)
    with client.session_transaction() as sess:
        sess["_user_id"] = str(user.id)
        sess["_fresh"] = True


def _get(db_session, username):
    return db_session.query(User).filter_by(username=username).one()


@pytest.fixture
def admin(db_session):
    user = User(email="admin@example.com", username="boss", display_name="Boss", role=UserRole.ADMIN)
    user.set_password("AdminPass789!")
    db_session.add(user)
    db_session.commit()
    return user


@pytest.fixture
def waiting(client, db_session):
    """Someone who signed up as a teacher and is still logged in."""
    client.post("/auth/register", data={**SIGN_UP, "account_type": "teacher", "school": "Raymond College"})
    return _get(db_session, "mrs_obi")


def test_signing_up_as_a_teacher_gives_a_student_account(client, waiting):
    assert waiting.role == UserRole.PLAYER
    assert waiting.is_waiting_for_teacher
    assert waiting.teacher_school == "Raymond College"
    assert client.get("/game/class").status_code == 403
    assert client.get("/play").status_code == 200


def test_a_teacher_must_name_a_school(client, db_session):
    response = client.post("/auth/register", data={**SIGN_UP, "account_type": "teacher", "school": "  "})
    assert b"Tell us your school" in response.data
    assert db_session.query(User).count() == 0


def test_a_student_is_not_waiting_even_with_a_school(client, db_session):
    client.post("/auth/register", data={**SIGN_UP, "account_type": "student", "school": "Raymond College"})
    assert not _get(db_session, "mrs_obi").is_waiting_for_teacher


def test_the_role_cannot_be_sent_with_the_form(client, db_session):
    client.post("/auth/register", data={**SIGN_UP, "account_type": "admin", "role": "teacher"})
    assert db_session.query(User).filter(User.role != UserRole.PLAYER).count() == 0


def test_admin_sees_and_approves_the_request(client, db_session, waiting, admin):
    _log_in(client, admin)
    assert b"waiting to be approved" in client.get("/admin/").data
    assert b"Raymond College" in client.get("/admin/users").data

    client.post(f"/admin/users/{waiting.id}/teacher", data={"decision": "approve"})
    db_session.refresh(waiting)
    assert waiting.role == UserRole.TEACHER
    assert not waiting.is_waiting_for_teacher
    assert db_session.query(Notification).filter_by(user_id=waiting.id).count() == 1

    _log_in(client, waiting)
    assert client.get("/game/class").status_code == 200


def test_admin_declines_the_request(client, db_session, waiting, admin):
    _log_in(client, admin)
    client.post(f"/admin/users/{waiting.id}/teacher", data={"decision": "decline"})
    db_session.refresh(waiting)
    assert waiting.role == UserRole.PLAYER
    assert not waiting.is_waiting_for_teacher


def test_admin_turns_a_teacher_back_into_a_student(client, db_session, sample_teacher, admin):
    _log_in(client, admin)
    client.post(f"/admin/users/{sample_teacher.id}/teacher", data={"decision": "remove"})
    db_session.refresh(sample_teacher)
    assert sample_teacher.role == UserRole.PLAYER


def test_an_admin_account_cannot_be_changed(client, db_session, admin):
    _log_in(client, admin)
    for decision in ("approve", "decline", "remove", "nonsense"):
        client.post(f"/admin/users/{admin.id}/teacher", data={"decision": decision})
    db_session.refresh(admin)
    assert admin.role == UserRole.ADMIN


def test_nobody_else_can_approve(client, db_session, waiting, sample_teacher):
    url = f"/admin/users/{waiting.id}/teacher"
    assert client.post(url, data={"decision": "approve"}).status_code == 403
    _log_in(client, sample_teacher)
    assert client.post(url, data={"decision": "approve"}).status_code == 403
    db_session.refresh(waiting)
    assert waiting.role == UserRole.PLAYER


def test_a_waiting_teacher_is_not_listed_as_a_student(client, waiting, sample_teacher):
    client.get("/play")  # shows, and so clears, the welcome message with their name
    _log_in(client, sample_teacher)
    assert b"Mrs Obi" not in client.get("/game/class").data
