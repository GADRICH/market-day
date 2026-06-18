"""
app/commands.py

Flask CLI commands for seeding the database.

Usage:
    flask seed business-types
    flask seed departments
    flask seed market-conditions
    flask seed all          # runs all three in order

These commands are safe to run multiple times — they check for
existing records before inserting (idempotent).
"""

from __future__ import annotations
import random
import math
import click
from flask import current_app
from flask.cli import with_appcontext
from app.extensions import db


def register_commands(app):
    """Register all CLI commands with the Flask app."""
    app.cli.add_command(seed_group)


@click.group("seed")
def seed_group():
    """Database seed commands."""
    pass


# ── Business types ────────────────────────────────────────────────────────────

@seed_group.command("business-types")
@with_appcontext
def seed_business_types():
    """Seed the 6 business type records."""
    from app.models.business import BusinessType

    existing = db.session.execute(
        db.select(db.func.count(BusinessType.id))
    ).scalar_one()

    if existing >= 6:
        click.echo("Business types already seeded — skipping.")
        return

    types = [
        {
            "name": "Consumer Electronics",
            "description": "Manufacture and sell electronic devices: phones, TVs, gadgets.",
            "icon": "ti-device-mobile",
            "min_starting_capital": 1_500_000,
            "max_starting_capital": 5_000_000,
            "difficulty_multiplier": 1.2,
            "base_demand_units": 1_200,
            "price_elasticity": 1.8,
            "seasonality_factor": 1.2,
        },
        {
            "name": "Food & Beverage",
            "description": "Produce and distribute food products across Lagos and beyond.",
            "icon": "ti-tools-kitchen-2",
            "min_starting_capital": 800_000,
            "max_starting_capital": 3_000_000,
            "difficulty_multiplier": 1.0,
            "base_demand_units": 2_000,
            "price_elasticity": 1.3,
            "seasonality_factor": 1.3,
        },
        {
            "name": "Fashion & Clothing",
            "description": "Design and retail clothing, shoes, and accessories.",
            "icon": "ti-hanger",
            "min_starting_capital": 1_000_000,
            "max_starting_capital": 4_000_000,
            "difficulty_multiplier": 1.1,
            "base_demand_units": 1_500,
            "price_elasticity": 1.6,
            "seasonality_factor": 1.4,
        },
        {
            "name": "Tech Software",
            "description": "Build and sell software products and digital services.",
            "icon": "ti-code",
            "min_starting_capital": 500_000,
            "max_starting_capital": 2_000_000,
            "difficulty_multiplier": 1.4,
            "base_demand_units": 800,
            "price_elasticity": 1.2,
            "seasonality_factor": 0.8,
        },
        {
            "name": "FMCG / Retail",
            "description": "Fast-moving consumer goods — everyday household products.",
            "icon": "ti-shopping-cart",
            "min_starting_capital": 700_000,
            "max_starting_capital": 2_500_000,
            "difficulty_multiplier": 0.9,
            "base_demand_units": 2_500,
            "price_elasticity": 1.4,
            "seasonality_factor": 1.1,
        },
        {
            "name": "Professional Services",
            "description": "Consultancy, legal, accounting, and business services.",
            "icon": "ti-briefcase",
            "min_starting_capital": 300_000,
            "max_starting_capital": 1_500_000,
            "difficulty_multiplier": 1.0,
            "base_demand_units": 600,
            "price_elasticity": 1.1,
            "seasonality_factor": 0.9,
        },
    ]

    for t in types:
        bt = BusinessType(**t)
        db.session.add(bt)

    db.session.commit()
    click.echo(f"Seeded {len(types)} business types.")


# ── Departments ───────────────────────────────────────────────────────────────

@seed_group.command("departments")
@with_appcontext
def seed_departments():
    """Seed the 8 department records."""
    from app.models.employee import Department

    existing = db.session.execute(
        db.select(db.func.count(Department.id))
    ).scalar_one()

    if existing >= 8:
        click.echo("Departments already seeded — skipping.")
        return

    departments = [
        {"name": "Operations",  "description": "Day-to-day production and logistics.",         "salary_multiplier": 1.00, "productivity_weight": 1.2},
        {"name": "Sales",       "description": "Customer acquisition and revenue generation.",  "salary_multiplier": 1.10, "productivity_weight": 1.4},
        {"name": "Marketing",   "description": "Brand building and customer communications.",   "salary_multiplier": 1.05, "productivity_weight": 1.1},
        {"name": "Finance",     "description": "Accounting, reporting, and financial control.", "salary_multiplier": 1.15, "productivity_weight": 1.0},
        {"name": "HR",          "description": "Recruitment, training, and people management.", "salary_multiplier": 1.00, "productivity_weight": 0.9},
        {"name": "IT",          "description": "Systems, data, and technology infrastructure.", "salary_multiplier": 1.20, "productivity_weight": 1.1},
        {"name": "Production",  "description": "Manufacturing and quality control.",            "salary_multiplier": 0.95, "productivity_weight": 1.3},
        {"name": "Management",  "description": "Executive and senior leadership functions.",    "salary_multiplier": 1.30, "productivity_weight": 1.0},
    ]

    for d in departments:
        dept = Department(**d)
        db.session.add(dept)

    db.session.commit()
    click.echo(f"Seeded {len(departments)} departments.")


# ── Market conditions ─────────────────────────────────────────────────────────

@seed_group.command("market-conditions")
@with_appcontext
def seed_market_conditions():
    """
    Generate 60 MarketCondition rows via procedural random walk.

    The macro indicators follow a gentle random walk with mean reversion
    to keep conditions realistic — no sudden 30% crashes unless an event fires.
    """
    from app.models.simulation import MarketCondition

    existing = db.session.execute(
        db.select(db.func.count(MarketCondition.id))
    ).scalar_one()

    if existing >= 60:
        click.echo("Market conditions already seeded — skipping.")
        return

    # Nigerian business news headlines (60 unique entries)
    headlines = [
        "CBN holds monetary policy rate steady amid inflation concerns",
        "Lagos port congestion eases — logistics costs decline",
        "Federal government announces SME stimulus package",
        "Naira stabilises against dollar after weeks of volatility",
        "Consumer spending rises ahead of festive season",
        "Power sector reforms boost manufacturing confidence",
        "Tech startup ecosystem draws record foreign investment",
        "Food inflation pressures household budgets nationwide",
        "Interest rate hike signals tighter monetary policy",
        "Oil revenue shortfall widens fiscal deficit concerns",
        "Retail sector reports strongest quarter in three years",
        "New trade corridors open with East African partners",
        "Youth unemployment hits record high — economists warn",
        "Manufacturing PMI rises for fifth consecutive month",
        "Infrastructure spending bill passes National Assembly",
        "Mobile payment adoption surges among urban consumers",
        "Agricultural output down 8% — weather disruptions cited",
        "Foreign exchange reserves reach 18-month high",
        "E-commerce platforms report 40% year-on-year growth",
        "Fuel subsidy removal continues to ripple through economy",
        "Banking sector records strong earnings — credit expands",
        "Investors cautious ahead of regulatory policy updates",
        "Consumer confidence climbs on wage growth signals",
        "Supply chain disruptions ease as imports normalise",
        "Property market cools in major cities — demand softens",
        "Manufacturing sector faces skilled labour shortage",
        "Digital economy contributes 18% to GDP — NBS report",
        "Inflation edges down as food prices moderate",
        "Pension fund reforms unlock long-term capital for businesses",
        "Small businesses reporting improved access to bank credit",
        "Export diversification strategy shows early results",
        "Fintech regulations updated — compliance costs rise",
        "Consumer electronics demand spikes in Q4",
        "Government procurement spending accelerates mid-year",
        "Commodity prices spike on global supply disruption",
        "Labour union negotiations could affect wage levels",
        "Tourism recovery boosts hospitality and retail sectors",
        "New industrial zones attract manufacturing investment",
        "Health sector spending grows 12% in budget allocation",
        "Education reforms boost demand for tech and services",
        "Currency reform supports export competitiveness",
        "Global recession fears dampen business investment",
        "Domestic demand resilient despite external headwinds",
        "Startups access ₦50bn SME development fund",
        "Electricity tariff hike raises operational costs",
        "Broadband expansion reaches new markets",
        "Tax compliance drive targets informal sector",
        "Consumer credit growth accelerates",
        "Nigeria climbs 10 places in ease of doing business index",
        "Festive season spending expected to break records",
        "Budget deficit narrowed — austerity measures in effect",
        "Private equity investment in Nigeria triples",
        "Harmonised trade tariffs boost regional commerce",
        "Food processing sector expands on policy incentives",
        "Micro-finance institutions scale lending to SMEs",
        "Import restrictions tighten on consumer goods",
        "Diaspora remittances sustain consumer spending",
        "Climate policy creates new green economy opportunities",
        "Health and wellness sector sees double-digit growth",
        "Financial inclusion drive reaches 70% of adults",
    ]

    # Starting values
    gdp            = 2.5
    inflation      = 4.5
    unemployment   = 6.0
    confidence     = 95.0
    interest_rate  = 9.0

    rng = random.Random(42)  # deterministic seed for reproducible data

    for month in range(1, 61):

        # Random walk with mean reversion
        gdp_target       = 2.5
        inflation_target = 5.0
        unemp_target     = 6.0
        cc_target        = 95.0

        gdp          = _mean_revert(gdp, gdp_target, 0.4, 0.3, rng, 0.0, 8.0)
        inflation    = _mean_revert(inflation, inflation_target, 0.3, 0.8, rng, 2.0, 18.0)
        unemployment = _mean_revert(unemployment, unemp_target, 0.2, 0.3, rng, 3.0, 15.0)
        confidence   = _mean_revert(confidence, cc_target, 3.0, 0.2, rng, 55.0, 135.0)

        # Interest rate tracks inflation with a 3-month lag (simplified: follows inflation)
        interest_rate = max(5.0, min(22.0, inflation * 1.8 + rng.uniform(-0.5, 0.5)))

        # Seasonal demand and cost multipliers
        calendar_month   = ((month - 1) % 12) + 1
        demand_mult      = _seasonal_demand(calendar_month)
        cost_mult        = 1.0 + (inflation - 5.0) * 0.01  # inflation above 5% raises costs
        cost_mult        = max(0.95, min(1.30, cost_mult))

        headline = headlines[month - 1]
        summary  = _build_summary(gdp, inflation, interest_rate, confidence)

        mc = MarketCondition(
            month_number=month,
            gdp_growth_pct=round(gdp, 2),
            inflation_rate_pct=round(inflation, 2),
            unemployment_rate_pct=round(unemployment, 2),
            consumer_confidence_idx=round(confidence, 1),
            base_interest_rate_pct=round(interest_rate, 2),
            demand_multiplier=round(demand_mult, 3),
            cost_multiplier=round(cost_mult, 3),
            headline=headline,
            summary=summary,
        )
        db.session.add(mc)

    db.session.commit()
    click.echo("Seeded 60 MarketCondition rows.")


def _mean_revert(
    current: float,
    target: float,
    step: float,
    reversion: float,
    rng: random.Random,
    low: float,
    high: float,
) -> float:
    """Random walk with mean reversion, clamped to [low, high]."""
    noise      = rng.gauss(0, step)
    rev_force  = (target - current) * reversion
    new_val    = current + noise + rev_force
    return max(low, min(high, new_val))


def _seasonal_demand(calendar_month: int) -> float:
    """Nigerian market seasonal demand pattern."""
    multipliers = {
        1: 0.85, 2: 0.95, 3: 0.98, 4: 1.05, 5: 0.92,
        6: 0.97, 7: 1.00, 8: 1.08, 9: 0.96, 10: 1.10,
        11: 1.18, 12: 1.30,
    }
    return multipliers.get(calendar_month, 1.0)


def _build_summary(gdp, inflation, interest, confidence) -> str:
    """Build a short market summary sentence from current indicators."""
    gdp_word     = "expanding" if gdp >= 2 else "contracting"
    inflation_word = "elevated" if inflation > 7 else "moderate" if inflation > 4 else "contained"
    cc_word      = "optimistic" if confidence > 100 else "cautious" if confidence > 80 else "pessimistic"

    return (
        f"Economy {gdp_word} at {gdp:.1f}% GDP growth. "
        f"Inflation {inflation_word} at {inflation:.1f}%. "
        f"Consumer sentiment {cc_word}. "
        f"Base lending rate {interest:.1f}%."
    )


# ── Achievements seed ─────────────────────────────────────────────────────────

@seed_group.command("achievements")
@with_appcontext
def seed_achievements():
    """Seed 50 achievement definitions."""
    from app.models.reporting import Achievement, AchievementCategory

    existing = db.session.execute(
        db.select(db.func.count(Achievement.id))
    ).scalar_one()

    if existing >= 50:
        click.echo("Achievements already seeded — skipping.")
        return

    achievements = [
        # Financial
        {"code": "FIRST_PROFIT",       "name": "First Profit",          "category": AchievementCategory.FINANCIAL,   "points": 10,  "description": "Record your first profitable month.",                      "unlock_condition": {"metric": "net_profit", "operator": "gte", "threshold": 0, "first_occurrence": True}},
        {"code": "PROFIT_STREAK_3",    "name": "On a Roll",             "category": AchievementCategory.FINANCIAL,   "points": 20,  "description": "Be profitable for 3 consecutive months.",                  "unlock_condition": {"metric": "consecutive_profit_months", "operator": "gte", "threshold": 3}},
        {"code": "PROFIT_STREAK_6",    "name": "Momentum",              "category": AchievementCategory.FINANCIAL,   "points": 40,  "description": "Be profitable for 6 consecutive months.",                  "unlock_condition": {"metric": "consecutive_profit_months", "operator": "gte", "threshold": 6}},
        {"code": "PROFIT_STREAK_12",   "name": "Unstoppable",           "category": AchievementCategory.FINANCIAL,   "points": 80,  "description": "Be profitable for 12 consecutive months.",                 "unlock_condition": {"metric": "consecutive_profit_months", "operator": "gte", "threshold": 12}},
        {"code": "MILLIONAIRE",        "name": "First Million",         "category": AchievementCategory.FINANCIAL,   "points": 50,  "description": "Reach ₦1,000,000 net worth.",                              "unlock_condition": {"metric": "net_worth", "operator": "gte", "threshold": 1_000_000}},
        {"code": "TEN_MILLIONAIRE",    "name": "Ten Million Club",      "category": AchievementCategory.FINANCIAL,   "points": 100, "description": "Reach ₦10,000,000 net worth.",                             "unlock_condition": {"metric": "net_worth", "operator": "gte", "threshold": 10_000_000}},
        {"code": "ZERO_DEBT",          "name": "Debt Free",             "category": AchievementCategory.FINANCIAL,   "points": 30,  "description": "Clear all outstanding loans.",                             "unlock_condition": {"metric": "total_liabilities", "operator": "eq", "threshold": 0}},
        {"code": "HIGH_MARGIN",        "name": "Premium Operator",      "category": AchievementCategory.FINANCIAL,   "points": 40,  "description": "Maintain a net margin above 30% for 3 months.",            "unlock_condition": {"metric": "net_margin_pct_streak", "operator": "gte", "threshold": 3}},
        {"code": "CASH_HOARD",         "name": "War Chest",             "category": AchievementCategory.FINANCIAL,   "points": 40,  "description": "Hold ₦5,000,000 in cash at month end.",                    "unlock_condition": {"metric": "current_cash", "operator": "gte", "threshold": 5_000_000}},

        # Growth
        {"code": "HIRE_5",             "name": "Team Player",           "category": AchievementCategory.GROWTH,      "points": 10,  "description": "Hire your first 5 employees.",                             "unlock_condition": {"metric": "employee_count", "operator": "gte", "threshold": 5}},
        {"code": "HIRE_20",            "name": "Growing Company",       "category": AchievementCategory.GROWTH,      "points": 25,  "description": "Grow your team to 20 employees.",                          "unlock_condition": {"metric": "employee_count", "operator": "gte", "threshold": 20}},
        {"code": "HIRE_50",            "name": "Corporation",           "category": AchievementCategory.GROWTH,      "points": 60,  "description": "Build a team of 50 employees.",                            "unlock_condition": {"metric": "employee_count", "operator": "gte", "threshold": 50}},
        {"code": "HIGH_MORALE",        "name": "Great Place to Work",   "category": AchievementCategory.GROWTH,      "points": 35,  "description": "Maintain average employee morale above 85 for 3 months.", "unlock_condition": {"metric": "morale_streak", "operator": "gte", "threshold": 3}},
        {"code": "MARKET_LEADER",      "name": "Market Leader",         "category": AchievementCategory.MARKET,      "points": 75,  "description": "Capture more than 35% market share.",                     "unlock_condition": {"metric": "market_share_pct", "operator": "gte", "threshold": 35}},
        {"code": "REP_80",             "name": "Trusted Brand",         "category": AchievementCategory.MARKET,      "points": 40,  "description": "Reach a reputation score of 80.",                          "unlock_condition": {"metric": "reputation_score", "operator": "gte", "threshold": 80}},
        {"code": "REP_100",            "name": "Legendary Brand",       "category": AchievementCategory.MARKET,      "points": 100, "description": "Achieve a perfect reputation score of 100.",               "unlock_condition": {"metric": "reputation_score", "operator": "gte", "threshold": 100}},

        # Resilience
        {"code": "SURVIVED_YEAR_1",    "name": "Year One Survivor",     "category": AchievementCategory.RESILIENCE,  "points": 30,  "description": "Keep your business alive for 12 months.",                 "unlock_condition": {"metric": "current_month", "operator": "gte", "threshold": 12}},
        {"code": "SURVIVED_YEAR_3",    "name": "Three-Year Business",   "category": AchievementCategory.RESILIENCE,  "points": 70,  "description": "Keep your business alive for 36 months.",                 "unlock_condition": {"metric": "current_month", "operator": "gte", "threshold": 36}},
        {"code": "SURVIVED_YEAR_5",    "name": "Five-Year Veteran",     "category": AchievementCategory.RESILIENCE,  "points": 150, "description": "Complete the full 60-month simulation.",                   "unlock_condition": {"metric": "current_month", "operator": "gte", "threshold": 60}},
        {"code": "COMEBACK",           "name": "The Comeback",          "category": AchievementCategory.RESILIENCE,  "points": 50,  "description": "Record a profit after a loss month.",                      "unlock_condition": {"metric": "loss_then_profit", "operator": "eq", "threshold": True}},
        {"code": "CRISIS_SURVIVED",    "name": "Crisis Manager",        "category": AchievementCategory.RESILIENCE,  "points": 45,  "description": "Survive 3 or more major negative events.",                "unlock_condition": {"metric": "major_events_survived", "operator": "gte", "threshold": 3}},

        # Strategy
        {"code": "PRICE_CUTTER",       "name": "Discount King",         "category": AchievementCategory.STRATEGY,    "points": 20,  "description": "Price your product 20% below all competitors.",            "unlock_condition": {"metric": "price_below_competitors_pct", "operator": "gte", "threshold": 20}},
        {"code": "PREMIUM_BRAND",      "name": "Premium Brand",         "category": AchievementCategory.STRATEGY,    "points": 35,  "description": "Price 20% above competitors and maintain rep above 70.",   "unlock_condition": {"metric": "premium_brand_achieved", "operator": "eq", "threshold": True}},
        {"code": "ZERO_MARKETING",     "name": "Word of Mouth",         "category": AchievementCategory.STRATEGY,    "points": 25,  "description": "Be profitable with zero marketing spend.",                 "unlock_condition": {"metric": "profitable_zero_marketing", "operator": "eq", "threshold": True}},
        {"code": "MAX_QUALITY",        "name": "Perfectionist",         "category": AchievementCategory.STRATEGY,    "points": 40,  "description": "Reach quality level 10.",                                  "unlock_condition": {"metric": "quality_level", "operator": "gte", "threshold": 10}},
        {"code": "BOOTSTRAPPED",       "name": "Bootstrapped",          "category": AchievementCategory.STRATEGY,    "points": 50,  "description": "Never take a loan after month 6.",                         "unlock_condition": {"metric": "loan_free_after_6", "operator": "eq", "threshold": True}},

        # Market
        {"code": "FIRST_SALE",         "name": "Open for Business",     "category": AchievementCategory.MARKET,      "points": 5,   "description": "Make your first sale.",                                    "unlock_condition": {"metric": "units_sold", "operator": "gte", "threshold": 1}},
        {"code": "THOUSAND_UNITS",     "name": "Volume Player",         "category": AchievementCategory.MARKET,      "points": 30,  "description": "Sell 1,000 units in a single month.",                      "unlock_condition": {"metric": "monthly_units_sold", "operator": "gte", "threshold": 1000}},
        {"code": "NO_STOCKOUT_6",      "name": "Reliable Supply",       "category": AchievementCategory.MARKET,      "points": 35,  "description": "Go 6 months without a stockout.",                          "unlock_condition": {"metric": "no_stockout_streak", "operator": "gte", "threshold": 6}},
        {"code": "BEAT_ALL_RIVALS",    "name": "Top Dog",               "category": AchievementCategory.MARKET,      "points": 80,  "description": "Hold more market share than every competitor.",             "unlock_condition": {"metric": "leading_market_share", "operator": "eq", "threshold": True}},
    ]

    for a in achievements:
        ach = Achievement(**a)
        db.session.add(ach)

    db.session.commit()
    click.echo(f"Seeded {len(achievements)} achievements.")


# ── Seed all ──────────────────────────────────────────────────────────────────

@seed_group.command("all")
@with_appcontext
def seed_all():
    """Run all seed commands in dependency order."""
    from click import Context
    from flask.cli import ScriptInfo
    ctx = click.get_current_context()
    ctx.invoke(seed_business_types)
    ctx.invoke(seed_departments)
    ctx.invoke(seed_market_conditions)
    ctx.invoke(seed_achievements)
    click.echo("All seed data loaded.")