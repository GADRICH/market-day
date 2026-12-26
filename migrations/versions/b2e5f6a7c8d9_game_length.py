"""Record how long each game was

Games went from 12 market days to 7. Longer games earn more, so the two are
ranked separately. Every game saved before this migration was a 12-day one.

Revision ID: b2e5f6a7c8d9
Revises: a1d4e5f6b7c8
Create Date: 2026-12-26 21:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = 'b2e5f6a7c8d9'
down_revision = 'a1d4e5f6b7c8'
branch_labels = None
depends_on = None


def upgrade():
    # The default stays: while a deploy is under way, the previous version of the
    # app is still saving 12-day games and does not know about this column.
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.add_column(sa.Column('game_days', sa.Integer(), nullable=False, server_default='12'))


def downgrade():
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.drop_column('game_days')
