"""Market Day: add game_results

The monthly business simulation was replaced by the Market Day game.
This adds the table that stores finished games.

The old simulation tables (businesses, simulation_months, loans, ...) are
left in place so no existing data is lost. They are no longer used by the
app; drop them in a later migration once you're sure you don't need them.

Revision ID: a1d4e5f6b7c8
Revises: 8f74195889c4
Create Date: 2026-12-22 05:20:00
"""
from alembic import op
import sqlalchemy as sa


revision = 'a1d4e5f6b7c8'
down_revision = '8f74195889c4'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'game_results',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('product', sa.String(length=20), nullable=False),
        sa.Column('seed', sa.BigInteger(), nullable=True),
        sa.Column('start_cash', sa.Integer(), nullable=False),
        sa.Column('final_cash', sa.Integer(), nullable=False),
        sa.Column('profit', sa.Integer(), nullable=False),
        sa.Column('days_played', sa.Integer(), nullable=False),
        sa.Column('went_bust', sa.Boolean(), nullable=False),
        sa.Column('grade', sa.String(length=1), nullable=False),
        sa.Column('badges', sa.JSON(), nullable=False),
        sa.Column('days', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.create_index('ix_game_results_user_id', ['user_id'], unique=False)
        batch_op.create_index('ix_game_results_user_created', ['user_id', 'created_at'], unique=False)
        batch_op.create_index('ix_game_results_final_cash', ['final_cash'], unique=False)


def downgrade():
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.drop_index('ix_game_results_final_cash')
        batch_op.drop_index('ix_game_results_user_created')
        batch_op.drop_index('ix_game_results_user_id')
    op.drop_table('game_results')
