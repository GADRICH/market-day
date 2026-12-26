"""Keep each student's answers to the check at the end of a game

Revision ID: c3f6a7b8d9e0
Revises: b2e5f6a7c8d9
Create Date: 2026-12-26 22:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = 'c3f6a7b8d9e0'
down_revision = 'b2e5f6a7c8d9'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.add_column(sa.Column('quiz', sa.JSON(), nullable=True))


def downgrade():
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.drop_column('quiz')
