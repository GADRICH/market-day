"""
app/blueprints/game/routes.py

Market Day: the student game.

GET  /play                   — the game page (React app mounts here)
POST /game/api/results       — save a finished game (called by the React app)
GET  /game/api/leaderboard   — class leaderboard, best game per student
GET  /game/history           — the current student's past games
GET  /game/class             — teacher view: how every student played
"""

from __future__ import annotations
from flask import render_template, request, jsonify, abort
from flask_login import login_required, current_user
from sqlalchemy import select, func

from app.blueprints.game import game_bp
from app.extensions import db
from app.models.game import GameResult, PRODUCTS, GRADES
from app.models.user import User, UserRole

MAX_DAYS = 30
DAY_INT_FIELDS = ("day", "price", "bought", "sold", "spoiled", "wholesale", "profit", "cash")

PRODUCT_LABELS = {"puffpuff": "🍩 Puff-puff", "zobo": "🥤 Zobo", "chargers": "🔌 Chargers"}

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
}


@game_bp.app_template_filter("concept_names")
def concept_names(ids) -> str:
    """['demand', 'surplus'] -> 'Law of demand, Surplus'"""
    return ", ".join(CONCEPT_LABELS.get(i, i) for i in ids or [])


@game_bp.app_context_processor
def _labels():
    return {"product_labels": PRODUCT_LABELS, "concept_labels": CONCEPT_LABELS}


# ── Pages ─────────────────────────────────────────────────────────────────────

@game_bp.route("/play")
@login_required
def play():
    return render_template("pages/game/play.html")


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
    return render_template(
        "pages/game/history.html",
        results=results,
        best=max(results, key=lambda g: g.final_cash) if results else None,
        best_grade=min((r.grade for r in results), default=None),
        met=met,
    )


@game_bp.route("/game/class")
@login_required
def class_view():
    if not current_user.is_teacher:
        abort(403)

    students = db.session.execute(
        select(User).where(User.role == UserRole.PLAYER).order_by(User.display_name)
    ).scalars().all()

    results = db.session.execute(
        select(GameResult).order_by(GameResult.created_at.desc())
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
            "best": max(games, key=lambda g: g.final_cash) if games else None,
            "latest": games[0] if games else None,
            "concepts": concepts,
        })
    rows.sort(key=lambda r: (r["best"] is None, -(r["best"].final_cash if r["best"] else 0)))

    # How many students have met each idea, most-met first; never-met ideas last.
    concept_counts = sorted(
        ((cid, label, sum(1 for r in rows if cid in r["concepts"])) for cid, label in CONCEPT_LABELS.items()),
        key=lambda t: -t[2],
    )
    played = [r for r in rows if r["games"]]
    return render_template(
        "pages/game/class.html",
        rows=rows,
        played_count=len(played),
        game_count=sum(len(r["games"]) for r in rows),
        concept_counts=concept_counts,
    )


# ── API ───────────────────────────────────────────────────────────────────────

def _int(value, lo: int, hi: int) -> int:
    try:
        v = int(round(float(value)))
    except (TypeError, ValueError):
        raise ValueError("not a number")
    if v < lo or v > hi:
        raise ValueError("out of range")
    return v


def _clean_days(raw) -> list[dict]:
    if not isinstance(raw, list) or len(raw) > MAX_DAYS:
        raise ValueError("days must be a list")
    days = []
    for d in raw:
        if not isinstance(d, dict):
            raise ValueError("bad day")
        clean = {k: _int(d.get(k, 0), -10**8, 10**8) for k in DAY_INT_FIELDS}
        clean["events"] = [str(e)[:30] for e in (d.get("events") or [])][:5]
        clean["concepts"] = [str(c)[:30] for c in (d.get("concepts") or []) if str(c) in CONCEPT_LABELS][:5]
        days.append(clean)
    return days


@game_bp.route("/game/api/results", methods=["POST"])
@login_required
def save_result():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    try:
        product = str(data.get("product"))
        if product not in PRODUCTS:
            raise ValueError("unknown product")
        grade = str(data.get("grade"))
        if grade not in GRADES:
            raise ValueError("bad grade")
        start_cash = _int(data.get("start_cash"), 1, 10**7)
        final_cash = _int(data.get("final_cash"), -10**7, 10**9)
        days = _clean_days(data.get("days"))
        days_played = _int(data.get("days_played"), 1, MAX_DAYS)
        badges = [str(b)[:30] for b in (data.get("badges") or []) if isinstance(b, str)][:20]
        seed = data.get("seed")
        seed = _int(seed, 0, 2**53) if seed is not None else None
    except ValueError as exc:
        return jsonify({"error": f"Invalid game result: {exc}"}), 400

    result = GameResult(
        user_id=current_user.id,
        product=product,
        seed=seed,
        start_cash=start_cash,
        final_cash=final_cash,
        profit=final_cash - start_cash,
        days_played=days_played,
        went_bust=bool(data.get("went_bust")),
        grade=grade,
        badges=badges,
        days=days,
    )
    db.session.add(result)
    db.session.commit()
    return jsonify({"id": result.id}), 201


@game_bp.route("/game/api/leaderboard")
@login_required
def leaderboard():
    """Top 10 students by their best final cash (one entry per student)."""
    rows = db.session.execute(
        select(GameResult, User)
        .join(User, User.id == GameResult.user_id)
        .order_by(GameResult.final_cash.desc(), GameResult.created_at.asc())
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
            "final_cash": result.final_cash,
            "grade": result.grade,
            "is_you": user.id == current_user.id,
        })
        if len(entries) == 10:
            break

    games_played = db.session.execute(
        select(func.count(GameResult.id)).where(GameResult.user_id == current_user.id)
    ).scalar_one()
    return jsonify({"entries": entries, "your_games": games_played})
