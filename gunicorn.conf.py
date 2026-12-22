"""
gunicorn.conf.py — production server settings.

    gunicorn --config gunicorn.conf.py wsgi:app
"""

import os

# Render (and most hosts) tell the app which port to listen on via $PORT.
bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"

# Small instances (e.g. Render free, 512 MB) are happiest with 2 sync workers.
workers = int(os.environ.get("WEB_CONCURRENCY", "2"))
threads = int(os.environ.get("GUNICORN_THREADS", "2"))
timeout = 60

accesslog = "-"
errorlog = "-"
loglevel = os.environ.get("LOG_LEVEL", "info")
