"""Teacher requests: people who sign up as a teacher wait for an admin

Revision ID: e5b8c9d0f1a2
Revises: d4a7b8c9e0f1
"""
from alembic import op
import sqlalchemy as sa


revision = 'e5b8c9d0f1a2'
down_revision = 'd4a7b8c9e0f1'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('teacher_requested_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('teacher_school', sa.String(length=150), nullable=True))


def downgrade():
    op.drop_column('users', 'teacher_school')
    op.drop_column('users', 'teacher_requested_at')
