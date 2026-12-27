"""Copy every account and game from Strefia's old database (Render) into this one.

    sudo /opt/strefia/deploy/aws/manage.sh python deploy/aws/copy_data.py

It asks for the old database's address, only reads from it, and copies everything
or nothing. It stops if this database already has accounts, so it can't mix two sites.
"""

import getpass
import os
import sys

sys.path.insert(0, os.getcwd())

from sqlalchemy import create_engine, func, insert, select, text, update  # noqa: E402

from app.extensions import db  # noqa: E402
from wsgi import app  # noqa: E402


def main() -> None:
    address = getpass.getpass("Paste the External Database URL from Render (it stays hidden), then press Enter: ").strip()
    if not address.startswith(("postgres://", "postgresql://")):
        sys.exit("That doesn't look like a database address. It starts with postgresql://")
    old = create_engine(address.replace("postgres://", "postgresql://", 1), connect_args={"sslmode": os.environ.get("OLD_SSLMODE", "require")})

    with app.app_context(), old.connect() as source, db.engine.begin() as target:
        users = db.metadata.tables["users"]
        if target.scalar(select(func.count()).select_from(users)):
            sys.exit("This database already has accounts, so nothing was copied.")
        versions = [c.scalar(text("SELECT version_num FROM alembic_version")) for c in (source, target)]
        if versions[0] != versions[1]:
            sys.exit(f"The two sites run different versions ({versions[0]} and {versions[1]}). Update both to the newest code first.")

        for table in db.metadata.sorted_tables:
            rows = [dict(row) for row in source.execute(select(table)).mappings()]
            classes = []
            if table is users:  # a student can come before their teacher, so join the classes afterwards
                classes = [(row["id"], row["teacher_id"]) for row in rows if row["teacher_id"]]
                rows = [{**row, "teacher_id": None} for row in rows]
            if rows:
                target.execute(insert(table), rows)
            for student, teacher in classes:
                target.execute(update(users).where(users.c.id == student).values(teacher_id=teacher))
            # New rows must carry on from the highest number that was copied.
            target.execute(text(f"SELECT setval(pg_get_serial_sequence('{table.name}', 'id'), (SELECT coalesce(max(id), 0) + 1 FROM {table.name}), false)"))
            print(f"  {table.name}: {len(rows)} copied")
    print("Done. Everyone can log in with the same email and password as before.")


if __name__ == "__main__":
    main()
