"""Make Strefia's database and login on the blog's PostgreSQL server, and write its settings.

Run by setup.sh as root. ADMIN_DATABASE_URL is the blog's own connection. The new
login can only open Strefia's tables, so the two apps can't read each other's data.
"""

import os
import secrets
import sys

import psycopg2
from psycopg2 import sql
from sqlalchemy.engine import make_url

NAME = "strefia"  # both the database and the login


def main(env_file: str) -> None:
    admin = make_url(os.environ["ADMIN_DATABASE_URL"])
    password = secrets.token_urlsafe(32)
    name = sql.Identifier(NAME)

    conn = psycopg2.connect(admin.set(drivername="postgresql").render_as_string(hide_password=False))
    conn.autocommit = True  # CREATE DATABASE can't run inside a transaction
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (NAME,))
        verb = sql.SQL("ALTER" if cur.fetchone() else "CREATE")
        cur.execute(sql.SQL("{} ROLE {} LOGIN PASSWORD {}").format(verb, name, sql.Literal(password)))
        cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (NAME,))
        if not cur.fetchone():
            # The RDS admin isn't a superuser: it may only hand a database to a role it belongs to.
            cur.execute(sql.SQL("GRANT {} TO CURRENT_USER").format(name))
            cur.execute(sql.SQL("CREATE DATABASE {} OWNER {}").format(name, name))
        cur.execute(sql.SQL("REVOKE CONNECT ON DATABASE {} FROM PUBLIC").format(name))
    conn.close()

    url = admin.set(username=NAME, password=password, database=NAME).render_as_string(hide_password=False)
    settings = {
        "FLASK_ENV": "production",
        "FLASK_APP": "wsgi:app",
        "SECRET_KEY": secrets.token_urlsafe(48),
        "DATABASE_URL": url,
        "PROXY_COUNT": "2",  # CloudFront, then Nginx
        "WEB_CONCURRENCY": "1",  # one process, to fit beside the blog
        "GUNICORN_THREADS": "6",
    }
    # Only root can read this file; systemd hands the values to the app.
    with open(os.open(env_file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
        f.writelines(f"{key}='{value}'\n" for key, value in settings.items())
    print(f"    database '{NAME}' is ready, settings are in {env_file}")


if __name__ == "__main__":
    main(sys.argv[1])
