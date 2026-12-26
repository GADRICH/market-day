"""Record which week of the game was played

Revision ID: d4a7b8c9e0f1
Revises: c3f6a7b8d9e0
Create Date: 2026-12-26 23:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = 'd4a7b8c9e0f1'
down_revision = 'c3f6a7b8d9e0'
branch_labels = None
depends_on = None


def upgrade():
    # Every game so far was a Week 1 game.
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.add_column(sa.Column('week', sa.Integer(), nullable=False, server_default='1'))


def downgrade():
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.drop_column('week')
