"""
Works out the result of a finished Strefia game on the server.

The browser sends only the seed, the product, the week, each day's decisions and
the answers to the questions. This runs the same market engine the browser uses (frontend/src/engine, built to
app/game_engine/engine.js by `npm run build`) to get the score, so a student
cannot send in a made-up one.
"""

from __future__ import annotations
import json
from functools import lru_cache
from pathlib import Path

import quickjs

ENGINE_PATH = Path(__file__).resolve().parent.parent / "game_engine" / "engine.js"
MEMORY_LIMIT = 32 * 1024 * 1024
TIME_LIMIT_SECONDS = 5


class ReplayError(ValueError):
    """The decisions do not describe a real, finished game."""


@lru_cache(maxsize=1)
def _engine_source() -> str:
    return ENGINE_PATH.read_text(encoding="utf-8")


def replay_game(product: str, seed: int, days: list[dict], quiz: list[int] | None = None, week: int = 1) -> dict:
    # A fresh context per game: contexts must not be shared between threads.
    context = quickjs.Context()
    context.set_memory_limit(MEMORY_LIMIT)
    context.set_time_limit(TIME_LIMIT_SECONDS)
    context.eval(_engine_source())
    replay = context.get("replayGameJson")
    try:
        return json.loads(replay(json.dumps({"product": product, "seed": seed, "days": days, "quiz": quiz, "week": week})))
    except quickjs.JSException as exc:
        raise ReplayError("not a real finished game") from exc
