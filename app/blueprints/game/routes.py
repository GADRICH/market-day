"""
app/blueprints/game/routes.py

Strefia: the student game.

GET  /play                   — the game page (React app mounts here)
POST /game/api/results       — save a finished game (called by the React app)
POST /game/api/live          — how a game is going right now (called while it is played)
DELETE /game/api/live        — the student gave up this game
GET  /game/api/leaderboard   — class leaderboard, best game per student
GET  /game/history           — the current student's past games
GET  /game/class             — teacher view: how their own students played
POST /game/class/join        — a student joins a class with its code
POST /game/class/leave       — a student leaves their class
POST /game/class/remove/<id> — a teacher takes a student out of their class
"""

from __future__ import annotations
from datetime import datetime, timezone

from flask import render_template, request, jsonify, abort, flash, redirect, url_for
from flask_login import login_required, current_user
from sqlalchemy import select, func, or_
from sqlalchemy.exc import IntegrityError

from app.blueprints.game import game_bp
from app.extensions import db, limiter
from app.models.game import GameResult, LiveGame, GAME_DAYS, PRODUCTS, WEEKS
from app.models.user import User, UserRole
from app.services.game_replay import live_score, replay_game

MAX_DAYS = 30

PRODUCT_LABELS = {"puffpuff": "Puff-puff", "zobo": "Zobo", "chargers": "Chargers"}

CONCEPT_LABELS = {
    "demand": "Law of demand",
    "shortage": "Shortage",
    "surplus": "Surplus",
    "competition": "Competition",
    "costpush": "Cost-push inflation",
    "demand_shift": "Demand shift",
    "income": "Income and demand",
    "entry": "Market entry",
    "exit": "Market exit",
    "margin": "Profit per unit",
    "fixed_costs": "Fixed costs",
    "investment": "Investment",
    "profit": "Profit",
    "elasticity": "Elasticity of demand",
    "price_ceiling": "Price ceiling",
    "price_floor": "Price floor",
    "black_market": "Black market",
    "tax": "Sales tax",
    "subsidy": "Subsidy",
    "diminishing_returns": "Diminishing returns",
    "credit": "Borrowing and interest",
    "scale": "Economies of scale",
    "opportunity_cost": "Opportunity cost",
    "insurance": "Risk and insurance",
    "advertising": "Advertising",
    "growth": "Economic growth",
    "inflation": "Inflation",
    "exchange_rate": "Exchange rate",
    "interest_rates": "Interest rates",
    "unemployment": "Unemployment",
    "fiscal_policy": "Government spending",
    "trade": "International trade",
}


@game_bp.app_template_filter("concept_names")
def concept_names(ids) -> str:
    """['demand', 'surplus'] -> 'Law of demand, Surplus'"""
    return ", ".join(CONCEPT_LABELS.get(i, i) for i in ids or [])


@game_bp.app_context_processor
def _labels():
    return {"product_labels": PRODUCT_LABELS, "concept_labels": CONCEPT_LABELS, "game_days": GAME_DAYS, "weeks": WEEKS}


def _best(games: list[GameResult], old: bool = False, week: int = 1) -> GameResult | None:
    """The richest finish in one week of today's game, or among the older, longer games."""
    ranked = [g for g in games if (g.game_days != GAME_DAYS) == old and g.week == week]
    return max(ranked, key=lambda g: g.total, default=None)


# ── Pages ─────────────────────────────────────────────────────────────────────

def _open_week(user: User) -> int:
    """The last week this person may play. Finishing one without going bust opens the next."""
    if user.is_teacher:
        return max(WEEKS)
    finished = db.session.execute(
        select(func.max(GameResult.week)).where(
            GameResult.user_id == user.id,
            GameResult.game_days == GAME_DAYS,
            GameResult.went_bust.is_(False),
        )
    ).scalar()
    return min((finished or 0) + 1, max(WEEKS))


@game_bp.route("/play")
@login_required
def play():
    return render_template("pages/game/play.html", open_week=_open_week(current_user))


@game_bp.route("/game/history")
@login_required
def history():
    results = db.session.execute(
        select(GameResult)
        .where(GameResult.user_id == current_user.id)
        .order_by(GameResult.created_at.desc())
        .limit(50)
    ).scalars().all()
    met: list[str] = []
    for r in results:
        for c in r.concepts:
            if c not in met:
                met.append(c)
    # One record for each week, then the older games if there is nothing else.
    bests = {w: b for w in WEEKS if (b := _best(results, week=w))}
    best = next(iter(bests.values()), None) or _best(results, old=True)
    return render_template(
        "pages/game/history.html",
        results=results,
        best=best,
        other_bests=[b for b in bests.values() if b is not best],
        best_grade=min((r.grade for r in results if r.game_days == best.game_days and r.week == best.week), default=None),
        met=met,
    )


@game_bp.route("/game/class")
@login_required
def class_view():
    if not current_user.is_teacher:
        abort(403)
    class_code = current_user.ensure_class_code()
    db.session.commit()

    # Teachers see their own class. Admins see everyone, or only their class with ?show=mine.
    everyone = current_user.is_admin and request.args.get("show") != "mine"
    if everyone:
        which_students = [User.role == UserRole.PLAYER, User.teacher_requested_at.is_(None)]
    else:
        which_students = [User.teacher_id == current_user.id]

    students = db.session.execute(
        select(User)
        .where(*which_students)
        .order_by(User.display_name)
    ).scalars().all()

    results = db.session.execute(
        select(GameResult)
        .where(GameResult.user_id.in_([s.id for s in students]))
        .order_by(GameResult.created_at.desc())
    ).scalars().all()
    by_user: dict[int, list[GameResult]] = {}
    for r in results:
        by_user.setdefault(r.user_id, []).append(r)

    rows = []
    for s in students:
        games = by_user.get(s.id, [])
        concepts: list[str] = []
        for g in games:
            for c in g.concepts:
                if c not in concepts:
                    concepts.append(c)
        rows.append({
            "student": s,
            "games": games,
            "best": _best(games),
            "later": {w: b for w in WEEKS if w > 1 and (b := _best(games, week=w))},
            "old_best": _best(games, old=True),
            "latest": games[0] if games else None,
            "concepts": concepts,
        })
    rows.sort(key=lambda r: (r["best"] is None, -(r["best"].total if r["best"] else 0)))

    # How many students have met each idea, most-met first; never-met ideas last.
    concept_counts = sorted(
        ((cid, label, sum(1 for r in rows if cid in r["concepts"])) for cid, label in CONCEPT_LABELS.items()),
        key=lambda t: -t[2],
    )
    played = [r for r in rows if r["games"]]
    return render_template(
        "pages/game/class.html",
        rows=rows,
        class_code=class_code,
        everyone=everyone,
        later_weeks={
            w: sorted((r for r in rows if w in r["later"]), key=lambda r: -r["later"][w].total)
            for w in WEEKS if any(w in r["later"] for r in rows)
        },
        old_rows=sorted((r for r in rows if r["old_best"]), key=lambda r: -r["old_best"].total),
        played_count=len(played),
        game_count=sum(len(r["games"]) for r in rows),
        concept_counts=concept_counts,
        quiz_scores=_quiz_scores(results),
    )


@game_bp.route("/game/class/join", methods=["POST"])
@login_required
@limiter.limit("20 per hour", key_func=lambda: f"join-{current_user.get_id()}")  # stops guessing codes
def join_class():
    """A student joins a class with its code, or moves to another one."""
    teacher = User.teacher_with_code(request.form.get("class_code"))
    if current_user.is_teacher:
        flash("Only students can join a class.", "error")
    elif teacher is None:
        flash("We can't find that class. Check the code with your teacher.", "error")
    else:
        current_user.teacher = teacher
        db.session.commit()
        flash(f"You're in {teacher.display_name or teacher.username}'s class.", "success")
    return redirect(url_for("auth.profile"))


@game_bp.route("/game/class/leave", methods=["POST"])
@login_required
def leave_class():
    current_user.teacher = None
    db.session.commit()
    flash("You've left the class. Your games are still saved.", "success")
    return redirect(url_for("auth.profile"))


@game_bp.route("/game/class/remove/<int:student_id>", methods=["POST"])
@login_required
def remove_student(student_id):
    """A teacher takes someone out of their own class."""
    student = db.session.get(User, student_id)
    if not current_user.is_teacher or student is None or student.teacher_id != current_user.id:
        abort(404)
    student.teacher = None
    db.session.commit()
    flash(f"{student.display_name or student.username} is no longer in your class.", "success")
    return redirect(url_for("game.class_view", show="mine" if current_user.is_admin else None))


def _quiz_scores(results: list[GameResult]) -> list[dict]:
    """How the class answered on each idea in the check, hardest idea first."""
    asked: dict[str, int] = {}
    right: dict[str, int] = {}
    for game in results:
        for q in game.quiz or []:
            asked[q["concept"]] = asked.get(q["concept"], 0) + 1
            right[q["concept"]] = right.get(q["concept"], 0) + bool(q["right"])
    scores = [
        {"label": CONCEPT_LABELS.get(c, c), "right": right[c], "asked": n, "percent": round(100 * right[c] / n)}
        for c, n in asked.items()
    ]
    return sorted(scores, key=lambda s: (s["percent"], -s["asked"]))


# ── API ───────────────────────────────────────────────────────────────────────

def _int(value, lo: int, hi: int) -> int:
    try:
        v = int(round(float(value)))
    except (TypeError, ValueError, OverflowError):
        raise ValueError("not a number")
    if v < lo or v > hi:
        raise ValueError("out of range")
    return v


def _clean_decisions(raw, fewest: int = 1) -> list[dict]:
    if not isinstance(raw, list) or not fewest <= len(raw) <= MAX_DAYS:
        raise ValueError("days must be a list")
    days = []
    for d in raw:
        if not isinstance(d, dict):
            raise ValueError("bad day")
        upgrades = d.get("upgrades")
        if not isinstance(upgrades, list) or len(upgrades) > 5 or not all(isinstance(u, str) for u in upgrades):
            raise ValueError("bad upgrades")
        days.append({
            "price": _int(d.get("price"), 1, 10**6),
            "bought": _int(d.get("bought"), 0, 10**6),
            "upgrades": upgrades,
            "guess": _guess(d.get("guess")),
            # choices in Weeks 3 and 4; other weeks don't send them
            "helpers": _int(d.get("helpers", 0), 0, 10),
            "deal": d.get("deal") is True,
        })
    return days


def _guess(value) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str) or len(value) > 20:
        raise ValueError("bad guess")
    return value


def _clean_quiz(raw) -> list[int] | None:
    if raw is None:
        return None
    if not isinstance(raw, list) or not 1 <= len(raw) <= 10:
        raise ValueError("bad answers")
    return [_int(a, 0, 10) for a in raw]


def _which_game(data: dict) -> tuple[str, int, int]:
    """The product, seed and week, which together say which game this is."""
    product = str(data.get("product"))
    if product not in PRODUCTS:
        raise ValueError("unknown product")
    return product, _int(data.get("seed"), 0, 2**32 - 1), _int(data.get("week", 1), 1, max(WEEKS))


@game_bp.route("/game/api/results", methods=["POST"])
@login_required
def save_result():
    """
    Save a finished game. The browser sends decisions; the score is worked out
    here by replaying them, so any score in the request is ignored. The browser
    sends the game when it ends, and again once the student has done the check.
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    try:
        product, seed, week = _which_game(data)
        played = replay_game(product, seed, _clean_decisions(data.get("days")), _clean_quiz(data.get("quiz")), week)
    except ValueError as exc:
        return jsonify({"error": f"Invalid game result: {exc}"}), 400

    # Each game has its own random seed, so the same seed again is a repeated
    # save (or a second go at a market whose future is already known).
    existing = db.session.execute(
        select(GameResult).where(
            GameResult.user_id == current_user.id,
            GameResult.product == product,
            GameResult.seed == seed,
            GameResult.week == week,
        ).limit(1)
    ).scalar_one_or_none()
    if existing is not None:
        # Only the first answers count, and only for the game that was saved.
        if existing.quiz is None and played["quiz"] and existing.days == played["days"]:
            existing.quiz = played["quiz"]
            db.session.commit()
        return jsonify({"id": existing.id}), 200

    result = GameResult(
        user_id=current_user.id,
        product=product,
        seed=seed,
        profit=played["final_cash"] + played["stock_value"] - played["start_cash"],
        **played,
    )
    db.session.add(result)
    db.session.commit()
    return jsonify({"id": result.id}), 201


# A whole class plays from one school IP address, so the limit is for each person.
@game_bp.route("/game/api/live", methods=["POST", "DELETE"])
@login_required
@limiter.limit("60 per minute", key_func=lambda: f"live-{current_user.get_id()}")
def live_game():
    """
    Keep the back office's live chart up to date. As with a finished game, the
    browser sends decisions and how many were sold so far today, and the score
    is worked out here.
    """
    mine = db.session.get(LiveGame, current_user.id)
    if request.method == "DELETE":
        if mine is not None and not mine.finished:
            db.session.delete(mine)
            db.session.commit()
        return "", 204

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    try:
        product, seed, week = _which_game(data)
        sold = data.get("sold")
        sold = None if sold is None else _int(sold, 0, 10**6)
        now = live_score(product, seed, _clean_decisions(data.get("days"), fewest=0), week, sold)
    except ValueError as exc:
        return jsonify({"error": f"Invalid game: {exc}"}), 400

    if mine is None:
        mine = LiveGame(user_id=current_user.id)
        db.session.add(mine)
    elif mine.finished and (mine.product, mine.seed, mine.week) == (product, seed, week):
        return "", 204  # already over: its result and its finishing time stand
    mine.product, mine.seed = product, seed
    for field, value in now.items():
        setattr(mine, field, value)
    mine.seen_at = datetime.now(timezone.utc)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()  # a second tab got there first; the next report will do
    return "", 204


@game_bp.route("/game/api/leaderboard")
@login_required
def leaderboard():
    """The class board for one week (?week=2), and a separate one for the older 12-day games."""
    week = request.args.get("week", 1, type=int)
    games_played = db.session.execute(
        select(func.count(GameResult.id)).where(GameResult.user_id == current_user.id)
    ).scalar_one()
    people = _on_my_board(current_user)
    return jsonify({
        "entries": _top_ten(*people, GameResult.game_days == GAME_DAYS, GameResult.week == week),
        "old_entries": _top_ten(*people, GameResult.game_days != GAME_DAYS),
        "your_games": games_played,
    })


def _on_my_board(user: User) -> list:
    """
    Whose names this person may see on the leaderboard: their own class and its
    teacher. Students without a class share a board; admins see everyone.
    """
    if user.is_admin:
        return []
    teacher_id = user.id if user.is_teacher else user.teacher_id
    if teacher_id is None:
        return [User.role == UserRole.PLAYER, User.teacher_id.is_(None)]
    return [or_(User.teacher_id == teacher_id, User.id == teacher_id)]


def _top_ten(*which_games) -> list[dict]:
    """Top 10 students by their best finish (one entry per student)."""
    rows = db.session.execute(
        select(GameResult, User)
        .join(User, User.id == GameResult.user_id)
        .where(*which_games)
        .order_by(GameResult.total.desc(), GameResult.created_at.asc())
        .limit(500)
    ).all()

    entries, seen = [], set()
    for result, user in rows:
        if user.id in seen:
            continue
        seen.add(user.id)
        entries.append({
            "name": user.display_name or user.username,
            "product": result.product,
            "total": result.total,
            "final_cash": result.final_cash,  # read by pages opened before unsold chargers counted
            "grade": result.grade,
            "is_you": user.id == current_user.id,
        })
        if len(entries) == 10:
            break
    return entries
