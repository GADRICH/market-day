"""Class codes: each teacher has a class, and students join it with a code

Revision ID: f6c9d0e1a2b3
Revises: e5b8c9d0f1a2
"""
from alembic import op
import sqlalchemy as sa


revision = 'f6c9d0e1a2b3'
down_revision = 'e5b8c9d0f1a2'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('class_code', sa.String(length=8), nullable=True))
        batch_op.add_column(sa.Column('teacher_id', sa.Integer(), nullable=True))
        batch_op.create_unique_constraint('uq_users_class_code', ['class_code'])
        batch_op.create_index('ix_users_teacher_id', ['teacher_id'])
        batch_op.create_foreign_key('fk_users_teacher_id', 'users', ['teacher_id'], ['id'], ondelete='SET NULL')


def downgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('fk_users_teacher_id', type_='foreignkey')
        batch_op.drop_index('ix_users_teacher_id')
        batch_op.drop_constraint('uq_users_class_code', type_='unique')
        batch_op.drop_column('teacher_id')
        batch_op.drop_column('class_code')
