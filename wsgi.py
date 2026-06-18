"""
wsgi.py

Production WSGI entry point.

Used by Gunicorn:
    gunicorn --config gunicorn.conf.py wsgi:app

Used by Flask CLI:
    export FLASK_APP=wsgi:app
    flask run
"""

import os
from app import create_app

config_name = os.environ.get("FLASK_ENV", "development")
app = create_app(config_name)

if __name__ == "__main__":
    app.run()