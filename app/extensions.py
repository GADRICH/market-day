"""
app/extensions.py

Single initialisation point for all Flask extensions.

Extensions are initialised here without an app — the app is bound
later in create_app() via init_app(). This avoids circular imports
and keeps the extension objects importable from anywhere in the
package without pulling in the full app context.

Import pattern everywhere else:
    from app.extensions import db, login_manager, cache
"""

from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_login import LoginManager
from flask_wtf.csrf import CSRFProtect
from flask_caching import Cache
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

# ── Core ORM and migrations ───────────────────────────────────────────────────
db = SQLAlchemy()
migrate = Migrate()

# ── Authentication ────────────────────────────────────────────────────────────
login_manager = LoginManager()
login_manager.login_view = "auth.login"
login_manager.login_message = "Please sign in to continue."
login_manager.login_message_category = "warning"

# ── Security ──────────────────────────────────────────────────────────────────
csrf = CSRFProtect()

# ── Caching ───────────────────────────────────────────────────────────────────
cache = Cache()

# ── Rate limiting ─────────────────────────────────────────────────────────────
# Default limits come from RATELIMIT_DEFAULT in config.py. They are per IP
# address, and a whole classroom often shares one school IP, so keep them roomy.
limiter = Limiter(key_func=get_remote_address)