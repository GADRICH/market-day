"""
Base repository.

Every domain repository inherits from BaseRepository, which provides
the standard CRUD interface. Services never write raw SQLAlchemy queries —
they call repository methods instead.

This abstraction means:
- Query logic lives in one place per model
- Services are easier to unit test (repositories can be mocked)
- Switching query strategies (e.g. adding caching) requires changing
  only the repository, never the service
"""

from __future__ import annotations
from typing import Generic, TypeVar, Type
from app.extensions import db

T = TypeVar("T", bound=db.Model)


class BaseRepository(Generic[T]):
    """Generic CRUD repository. Subclass and set `model`."""

    model: Type[T]

    # ── Read ──────────────────────────────────────────────────────────────────

    def get_by_id(self, record_id: int) -> T | None:
        return db.session.get(self.model, record_id)

    def get_by_id_or_404(self, record_id: int) -> T:
        return db.get_or_404(self.model, record_id)

    def get_all(self) -> list[T]:
        return db.session.execute(
            db.select(self.model)
        ).scalars().all()

    def get_paginated(self, page: int = 1, per_page: int = 20):
        return db.paginate(
            db.select(self.model),
            page=page,
            per_page=per_page,
            error_out=False,
        )

    # ── Write ─────────────────────────────────────────────────────────────────

    def save(self, record: T) -> T:
        """Add or update a record and flush to get its id."""
        db.session.add(record)
        db.session.flush()
        return record

    def save_and_commit(self, record: T) -> T:
        db.session.add(record)
        db.session.commit()
        return record

    def delete(self, record: T) -> None:
        db.session.delete(record)
        db.session.flush()

    def commit(self) -> None:
        db.session.commit()

    def rollback(self) -> None:
        db.session.rollback()