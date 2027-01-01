"""
GameResult — one finished game of Strefia.

The game itself runs in the browser (React, see frontend/). When a game ends,
the browser sends a summary here so students can see a class leaderboard and
teachers can review how each student played, day by day.
"""

from __future__ import annotations
from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.hybrid import hybrid_property

from app.extensions import db
from app.models.base import TimestampMixin


PRODUCTS = ("puffpuff", "zobo", "chargers")

# How long a game is now (GAME_DAYS in frontend/src/engine/products.js). Longer
# games earn more, so scores are only ranked against games of the same length.
GAME_DAYS = 7

# Each week is a separate game with its own ideas (WEEKS in the same file).
WEEKS = {1: "The market", 2: "Prices and the government", 3: "Growing a business", 4: "The wider economy"}


class GameResult(TimestampMixin, db.Model):
    __tablename__ = "game_results"

    __table_args__ = (
        db.Index("ix_game_results_user_created", "user_id", "created_at"),
        db.Index("ix_game_results_final_cash", "final_cash"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product = db.Column(db.String(20), nullable=False)
    seed = db.Column(db.BigInteger, nullable=True)

    week = db.Column(db.Integer, nullable=False, default=1, server_default="1")

    start_cash = db.Column(db.Integer, nullable=False)
    final_cash = db.Column(db.Integer, nullable=False)
    # What the unsold chargers cost. They never spoil, so they count towards the score.
    stock_value = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    profit = db.Column(db.Integer, nullable=False)  # total - start_cash
    game_days = db.Column(db.Integer, nullable=False)  # length of the game: 12 until December 2026, then 7
    days_played = db.Column(db.Integer, nullable=False)
    went_bust = db.Column(db.Boolean, nullable=False, default=False)
    grade = db.Column(db.String(1), nullable=False)

    badges = db.Column(db.JSON, nullable=False, default=list)
    # One entry per day: price, bought, sold, spoiled, wholesale, profit, cash, events, concepts,
    # and guess ({concept, right}) if the student answered the question that morning
    days = db.Column(db.JSON, nullable=False, default=list)

    # The check at the end, [{concept, right}], or None if it was skipped
    quiz = db.Column(db.JSON(none_as_null=True), nullable=True)

    user = db.relationship("User", back_populates="game_results")

    @hybrid_property
    def total(self):
        """What the student finished with: cash and unsold chargers. Games are ranked by this."""
        return self.final_cash + self.stock_value

    @property
    def concepts(self) -> list[str]:
        """Economics ideas this student met during the game."""
        seen: list[str] = []
        for d in self.days or []:
            for c in d.get("concepts", []):
                if c not in seen:
                    seen.append(c)
        return seen

    @property
    def quiz_right(self) -> int:
        return sum(1 for q in self.quiz or [] if q["right"])

    @property
    def guesses(self) -> list[dict]:
        """The student's guesses before the market opened, one for each day they answered."""
        return [d["guess"] for d in self.days or [] if d.get("guess")]

    @property
    def guesses_right(self) -> int:
        return sum(1 for g in self.guesses if g["right"])

    def __repr__(self) -> str:
        return f"<GameResult user={self.user_id} product={self.product} total={self.total}>"


class LiveGame(TimestampMixin, db.Model):
    """
    The game someone is playing now, for the live chart in the back office. One
    row per person: their next game replaces it. Finished games are kept for
    good in GameResult; this is only for watching.
    """

    __tablename__ = "live_games"

    # The game page reports in every 20 seconds while someone is playing. Anyone
    # quiet for this long has left without finishing, so they drop off the chart.
    GONE_AFTER = timedelta(seconds=90)
    # People who did finish stay up long enough for a class to see who won.
    FINISHED_STAYS = timedelta(hours=1)

    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    product = db.Column(db.String(20), nullable=False)
    seed = db.Column(db.BigInteger, nullable=False)
    week = db.Column(db.Integer, nullable=False)
    start_cash = db.Column(db.Integer, nullable=False)
    score = db.Column(db.Integer, nullable=False)
    day = db.Column(db.Integer, nullable=False)
    game_days = db.Column(db.Integer, nullable=False)
    closes = db.Column(db.JSON, nullable=False, default=list)  # cash at the end of each day so far
    finished = db.Column(db.Boolean, nullable=False, default=False)
    went_bust = db.Column(db.Boolean, nullable=False, default=False)
    grade = db.Column(db.String(1), nullable=True)  # once finished
    seen_at = db.Column(db.DateTime(timezone=True), nullable=False, index=True)

    user = db.relationship("User", backref=db.backref("live_game", uselist=False, cascade="all, delete-orphan"))

    @classmethod
    def on_chart(cls):
        """Everyone playing now and everyone who finished a short while ago, highest score first."""
        now = datetime.now(timezone.utc)
        return cls.query.options(db.joinedload(cls.user)).filter(db.or_(
            cls.seen_at > now - cls.GONE_AFTER,
            db.and_(cls.finished, cls.seen_at > now - cls.FINISHED_STAYS),
        )).order_by(cls.score.desc(), cls.user_id)
