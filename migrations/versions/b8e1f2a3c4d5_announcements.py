"""Announcements: remember each one sent, so an admin can delete it

Announcements sent before this are rebuilt from the audit log and linked to
the notifications they created, so they can be deleted too.

Revision ID: b8e1f2a3c4d5
Revises: a7d0e1f2b3c4
"""
from datetime import timedelta

from alembic import op
import sqlalchemy as sa


revision = 'b8e1f2a3c4d5'
down_revision = 'a7d0e1f2b3c4'
branch_labels = None
depends_on = None

# An announcement's log entry and notifications are saved together.
SAVED_TOGETHER = timedelta(seconds=60)


def upgrade():
    op.create_table(
        'announcements',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('audience', sa.String(length=20), nullable=False),
        sa.Column('recipient_count', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('notifications', schema=None) as batch_op:
        batch_op.add_column(sa.Column('announcement_id', sa.Integer(), nullable=True))
        batch_op.create_index('ix_notifications_announcement_id', ['announcement_id'])
        batch_op.create_foreign_key(
            'fk_notifications_announcement_id', 'announcements', ['announcement_id'], ['id'], ondelete='CASCADE'
        )
    _link_old_announcements()


def _link_old_announcements():
    db = op.get_bind()
    when = sa.DateTime(timezone=True)
    logs = sa.table('audit_logs', sa.column('id'), sa.column('payload', sa.JSON), sa.column('created_at', when))
    notes = sa.table(
        'notifications', sa.column('id'), sa.column('title'), sa.column('message'),
        sa.column('created_at', when), sa.column('announcement_id'),
    )
    sent = sa.table(
        'announcements', sa.column('id', sa.Integer), sa.column('title'), sa.column('message'), sa.column('audience'),
        sa.column('recipient_count'), sa.column('created_at', when), sa.column('updated_at', when),
    )

    old = [
        log for log in db.execute(sa.select(logs.c.payload, logs.c.created_at, logs.c.id).order_by(logs.c.id))
        if isinstance(log.payload, dict) and log.payload.get('action') == 'announcement' and log.payload.get('title')
    ]
    if not old:
        return

    # Each notification belongs to the nearest announcement with its headline.
    found = {}
    titles = {log.payload['title'] for log in old}
    for note in db.execute(sa.select(notes).where(notes.c.title.in_(titles)).order_by(notes.c.id)):
        near = [
            log for log in old
            if log.payload['title'] == note.title and abs(log.created_at - note.created_at) <= SAVED_TOGETHER
        ]
        if near:
            log = min(near, key=lambda log: abs(log.created_at - note.created_at))
            found.setdefault(log.id, []).append(note)

    for log in old:
        mine = found.get(log.id)
        if not mine:
            continue  # nobody has it any more
        announcement_id = db.execute(
            sa.insert(sent).values(
                title=log.payload['title'],
                message=mine[0].message,
                audience=log.payload.get('audience') or 'all',
                recipient_count=log.payload.get('recipient_count') or len(mine),
                created_at=log.created_at,
                updated_at=log.created_at,
            ).returning(sent.c.id)
        ).scalar_one()
        db.execute(
            sa.update(notes).where(notes.c.id.in_([n.id for n in mine])).values(announcement_id=announcement_id)
        )


def downgrade():
    with op.batch_alter_table('notifications', schema=None) as batch_op:
        batch_op.drop_constraint('fk_notifications_announcement_id', type_='foreignkey')
        batch_op.drop_index('ix_notifications_announcement_id')
        batch_op.drop_column('announcement_id')
    op.drop_table('announcements')
