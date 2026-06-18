"""
Application configuration.

Three config classes:
  DevelopmentConfig  — local dev, SQLite-friendly defaults, debug on
  StagingConfig      — mirrors production but with verbose logging
  ProductionConfig   — hardened, no debug, requires all env vars set

All secrets come from environment variables via python-dotenv.
Never hardcode credentials — fail loudly if required vars are missing.
"""

import os
from datetime import timedelta


class BaseConfig:
    """Shared defaults across all environments."""

    # ── Core ──────────────────────────────────────────────────────────────────
    SECRET_KEY = os.environ.get("SECRET_KEY") or "change-me-in-production"
    DEBUG = False
    TESTING = False

    # ── Database ──────────────────────────────────────────────────────────────
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
        "pool_recycle": 3600,
    }

    # ── Sessions ──────────────────────────────────────────────────────────────
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    # ── WTForms ───────────────────────────────────────────────────────────────
    WTF_CSRF_ENABLED = True
    WTF_CSRF_TIME_LIMIT = 3600

    # ── Cache ─────────────────────────────────────────────────────────────────
    CACHE_TYPE = "SimpleCache"
    CACHE_DEFAULT_TIMEOUT = 300

    # ── Rate limiting ─────────────────────────────────────────────────────────
    RATELIMIT_DEFAULT = "200 per day;50 per hour"
    RATELIMIT_STORAGE_URI = os.environ.get("REDIS_URL", "memory://")

    # ── Celery ────────────────────────────────────────────────────────────────
    CELERY_BROKER_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
    CELERY_RESULT_BACKEND = os.environ.get("REDIS_URL", "redis://localhost:6379/0")

    # ── Simulation ────────────────────────────────────────────────────────────
    SIM_ENGINE_VERSION = "1.0.0"
    SIM_MAX_MONTHS = 60                  # 5-year game cap
    SIM_BANKRUPTCY_LOSS_MONTHS = 3       # months of net loss before bankruptcy
    SIM_STARTING_REPUTATION = 50.0
    SIM_BASE_MARKET_SIZE = 10_000        # base units demanded per month

    # ── Pagination ────────────────────────────────────────────────────────────
    ITEMS_PER_PAGE = 20


class DevelopmentConfig(BaseConfig):
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL",
        "postgresql://bizplatform:bizplatform@localhost:5432/bizplatform_dev",
    )
    CACHE_TYPE = "SimpleCache"
    SESSION_COOKIE_SECURE = False

    # Verbose SQL in dev
    SQLALCHEMY_ECHO = False  # set True to log every query


class StagingConfig(BaseConfig):
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL",
        "postgresql://bizplatform:bizplatform@localhost:5432/bizplatform_staging",
    )
    SESSION_COOKIE_SECURE = True
    CACHE_TYPE = "RedisCache"
    CACHE_REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/1")


class ProductionConfig(BaseConfig):
    # In production every critical setting must come from the environment.
    # If a required variable is missing, we raise at startup — fail fast.

    @staticmethod
    def _require(name: str) -> str:
        value = os.environ.get(name)
        if not value:
            raise RuntimeError(
                f"Required environment variable '{name}' is not set. "
                "Refusing to start in production without it."
            )
        return value

    @property
    def SQLALCHEMY_DATABASE_URI(self):  # type: ignore[override]
        return self._require("DATABASE_URL")

    @property
    def SECRET_KEY(self):  # type: ignore[override]
        return self._require("SECRET_KEY")

    SESSION_COOKIE_SECURE = True
    SESSION_COOKIE_HTTPONLY = True
    WTF_CSRF_SSL_STRICT = True
    CACHE_TYPE = "RedisCache"
    CACHE_REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/1")

    # Force SSL in production
    PREFERRED_URL_SCHEME = "https"



class TestingConfig(BaseConfig):
    TESTING = True
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    WTF_CSRF_ENABLED = False
    RATELIMIT_ENABLED = False
    SESSION_COOKIE_SECURE = False
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_TASK_EAGER_PROPAGATES = True
    CACHE_TYPE = "SimpleCache"

config_by_name = {
    "development": DevelopmentConfig,
    "staging": StagingConfig,
    "production": ProductionConfig,
    "testing": TestingConfig,
    "default": DevelopmentConfig,
}