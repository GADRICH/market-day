"""Live games: the grade someone finished with

Revision ID: d0a3b4c5e6f7
Revises: c9f2a3b4d5e6
"""
from alembic import op
import sqlalchemy as sa


revision = 'd0a3b4c5e6f7'
down_revision = 'c9f2a3b4d5e6'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('live_games', sa.Column('grade', sa.String(length=1), nullable=True))


def downgrade():
    op.drop_column('live_games', 'grade')
