"""Live games: who is playing now, for the live chart in the back office

Revision ID: c9f2a3b4d5e6
Revises: b8e1f2a3c4d5
"""
from alembic import op
import sqlalchemy as sa


revision = 'c9f2a3b4d5e6'
down_revision = 'b8e1f2a3c4d5'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'live_games',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('product', sa.String(length=20), nullable=False),
        sa.Column('seed', sa.BigInteger(), nullable=False),
        sa.Column('week', sa.Integer(), nullable=False),
        sa.Column('start_cash', sa.Integer(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('day', sa.Integer(), nullable=False),
        sa.Column('game_days', sa.Integer(), nullable=False),
        sa.Column('closes', sa.JSON(), nullable=False),
        sa.Column('finished', sa.Boolean(), nullable=False),
        sa.Column('went_bust', sa.Boolean(), nullable=False),
        sa.Column('seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id'),
    )
    op.create_index('ix_live_games_seen_at', 'live_games', ['seen_at'])


def downgrade():
    op.drop_index('ix_live_games_seen_at', table_name='live_games')
    op.drop_table('live_games')
