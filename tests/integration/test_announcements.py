"""
tests/integration/test_announcements.py

An admin can post an announcement and delete it again after sending it.
"""

import pytest
from flask import g

from app.models.reporting import Announcement, AuditLog, Notification, NotificationType
from app.models.user import User, UserRole

NOTICE = {"title": "Tournament on Friday", "message": "Bring your best prices.", "audience": "all"}


def _log_in(client, user):
    # The app fixture keeps one app context open, so forget who was logged in before.
    g.pop("_login_user", None)
    with client.session_transaction() as sess:
        sess["_user_id"] = str(user.id)
        sess["_fresh"] = True


@pytest.fixture
def admin(db_session):
    user = User(email="admin@example.com", username="boss", display_name="Boss", role=UserRole.ADMIN)
    user.set_password("AdminPass789!")
    db_session.add(user)
    db_session.commit()
    return user


def _post(client, **changes):
    client.post("/admin/announcements", data={**NOTICE, **changes})
    return Announcement.query.order_by(Announcement.id.desc()).first()


def test_sent_announcements_are_listed(client, admin, sample_user):
    _log_in(client, admin)
    sent = _post(client, audience="players")
    assert sent.recipient_count == 1
    page = client.get("/admin/announcements").text
    assert "Bring your best prices." in page
    assert f"/admin/announcements/{sent.id}/delete" in page


def test_delete_takes_it_off_every_notice_board(client, db_session, admin, sample_user, sample_teacher):
    # Another notice with the same headline and one that isn't an announcement must both stay.
    db_session.add(Notification(
        user_id=sample_user.id, notification_type=NotificationType.INFO, title=NOTICE["title"], message="Not this one",
    ))
    db_session.commit()
    _log_in(client, admin)
    keep = _post(client, message="The second one")
    sent = _post(client)
    assert Notification.query.filter_by(announcement_id=sent.id).count() == 3

    page = client.post(f"/admin/announcements/{sent.id}/delete", follow_redirects=True)
    assert "was deleted" in page.text
    assert [a.id for a in Announcement.query] == [keep.id]
    assert Notification.query.filter_by(message=NOTICE["message"]).count() == 0
    assert Notification.query.count() == 4
    assert AuditLog.query.order_by(AuditLog.id.desc()).first().payload["action"] == "announcement_deleted"

    _log_in(client, sample_user)
    board = client.get("/notifications").text
    assert NOTICE["message"] not in board
    assert "The second one" in board


def test_deleting_twice_is_harmless(client, admin):
    _log_in(client, admin)
    sent_id = _post(client).id
    client.post(f"/admin/announcements/{sent_id}/delete")
    page = client.post(f"/admin/announcements/{sent_id}/delete", follow_redirects=True)
    assert page.status_code == 200
    assert "already deleted" in page.text


@pytest.mark.parametrize("who", ["sample_user", "sample_teacher"])
def test_only_admins_can_delete(client, admin, who, request):
    user = request.getfixturevalue(who)
    _log_in(client, admin)
    sent_id = _post(client).id
    _log_in(client, user)
    assert client.post(f"/admin/announcements/{sent_id}/delete").status_code == 403
    assert Announcement.query.count() == 1
