"""Count unsold chargers in the score

Chargers never spoil, so those left when a game ends now count at the price the
student paid. Charger games already saved are given the same treatment, worked
out from their day-by-day records, so that every score can be compared. Cash
alone still decides the old 12-day games, which have a leaderboard of their own.

Revision ID: a7d0e1f2b3c4
Revises: f6c9d0e1a2b3
Create Date: 2026-12-27 16:30:00
"""
from math import floor

from alembic import op
import sqlalchemy as sa


revision = 'a7d0e1f2b3c4'
down_revision = 'f6c9d0e1a2b3'
branch_labels = None
depends_on = None


results = sa.table(
    'game_results',
    sa.column('id', sa.Integer), sa.column('product', sa.String), sa.column('week', sa.Integer),
    sa.column('game_days', sa.Integer), sa.column('went_bust', sa.Boolean),
    sa.column('start_cash', sa.Integer), sa.column('final_cash', sa.Integer),
    sa.column('stock_value', sa.Integer), sa.column('profit', sa.Integer),
    sa.column('grade', sa.String), sa.column('badges', sa.JSON), sa.column('days', sa.JSON),
)

# The rules for chargers on 2026-12-27. Copied here because the game may change later.
STALL_FEE, WAGE, MAX_HELPERS = 2500, 1400, 3
BULK_MIN, ORDER_UNITS = 9, 3
GRADES = ((1.8, 'A'), (1.5, 'B'), (1.25, 'C'), (1.0, 'D'))


def _round(n):
    return floor(n + 0.5)  # as JavaScript does


def _ordered(day, stock, avg_cost):
    """How many chargers the wedding took (Week 3). The record doesn't say, but the profit does."""
    units = min(ORDER_UNITS, stock)
    if units + day['sold'] > stock:
        return 0
    paid = _round(day['wholesale'] * 1.5 / 50) * 50
    before_wages = day['sold'] * day['price'] + units * paid - _round((day['sold'] + units) * avg_cost) - STALL_FEE
    wages = before_wages - day['profit']
    return units if wages in [WAGE * n for n in range(MAX_HELPERS + 1)] else 0


def stock_value(days):
    """What the chargers left after the last day had cost."""
    stock, avg_cost, bulk_open = 0, 0, False
    for day in days:
        events = day.get('events') or []
        bulk_open = bulk_open or 'BULK_PRICE' in events
        bought = day['bought']
        unit_cost = _round(day['wholesale'] * 0.8) if bulk_open and bought >= BULK_MIN else day['wholesale']
        cost = stock * avg_cost + bought * unit_cost
        stock += bought
        avg_cost = cost / stock if stock else 0
        stock -= day['sold'] + (_ordered(day, stock, avg_cost) if 'BIG_ORDER' in events else 0)
    return _round(stock * avg_cost)


def grade_for(total, start_cash):
    return next((grade for least, grade in GRADES if total / start_cash >= least), 'E')


def upgrade():
    # The default stays: while a deploy is under way, the previous version of the
    # app is still saving games and does not know about this column.
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.add_column(sa.Column('stock_value', sa.Integer(), nullable=False, server_default='0'))

    db = op.get_bind()
    games = db.execute(sa.select(results).where(
        results.c.product == 'chargers', results.c.game_days == 7, results.c.went_bust.is_(False),
    )).all()
    for game in games:
        value = stock_value(game.days)
        if value <= 0:
            continue
        total = game.final_cash + value
        badges = list(game.badges)
        if total >= game.start_cash * 2 and 'doubled' not in badges:
            badges.append('doubled')
        db.execute(results.update().where(results.c.id == game.id).values(
            stock_value=value, profit=total - game.start_cash, grade=grade_for(total, game.start_cash), badges=badges,
        ))


def downgrade():
    db = op.get_bind()
    for game in db.execute(sa.select(results).where(results.c.stock_value > 0)).all():
        badges = [b for b in game.badges if b != 'doubled' or game.final_cash >= game.start_cash * 2]
        db.execute(results.update().where(results.c.id == game.id).values(
            profit=game.final_cash - game.start_cash, grade=grade_for(game.final_cash, game.start_cash), badges=badges,
        ))
    with op.batch_alter_table('game_results', schema=None) as batch_op:
        batch_op.drop_column('stock_value')
