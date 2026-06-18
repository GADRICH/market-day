"""
app/engine/seasonality_engine.py

Seasonality Engine — utility called by DemandEngine.

Not a standalone engine in the sequence — it's a pure function library
that DemandEngine and the economy engine both reference.

Nigerian market seasonal patterns
-----------------------------------
Month 1  (Jan): Post-Christmas slump. Consumer spending exhausted.       ×0.85
Month 2  (Feb): Valentine's surge for gifts/retail.                       ×0.95
Month 3  (Mar): Relatively flat.                                          ×0.98
Month 4  (Apr): Easter spending — food, clothing, entertainment.          ×1.05
Month 5  (May): School fees season — disposable income drops.             ×0.92
Month 6  (Jun): Mid-year; some businesses do half-year reviews.           ×0.97
Month 7  (Jul): Summer period — moderate.                                 ×1.00
Month 8  (Aug): Back-to-school. Electronics, stationery, clothing surge.  ×1.08
Month 9  (Sep): Post-school slump in some sectors.                        ×0.96
Month 10 (Oct): Pre-festive stocking and promotion begins.                ×1.10
Month 11 (Nov): Festive ramp-up. Black Friday equivalent.                 ×1.18
Month 12 (Dec): Peak festive season. Christmas + New Year.                ×1.30

Industry-specific modifiers (on top of base seasonality)
---------------------------------------------------------
consumer_electronics:   Aug ×1.15, Dec ×1.35   (gifts + back-to-school)
food_beverage:          Apr ×1.20, Dec ×1.25    (Easter, Christmas feasts)
fashion_clothing:       Apr ×1.15, Nov ×1.20    (Easter fashion, harmattan)
education_supplies:     Aug ×1.40, Sep ×1.30    (school resumption)
financial_services:     Jan ×0.90, Jun ×1.15    (year-end reviews)
"""

from __future__ import annotations

# Base Nigerian market seasonality (month 1 = January)
BASE_SEASONAL_MULTIPLIERS = {
    1:  0.85,
    2:  0.95,
    3:  0.98,
    4:  1.05,
    5:  0.92,
    6:  0.97,
    7:  1.00,
    8:  1.08,
    9:  0.96,
    10: 1.10,
    11: 1.18,
    12: 1.30,
}

# Industry-specific overrides — applied on top of base
INDUSTRY_OVERRIDES: dict[str, dict[int, float]] = {
    "consumer_electronics": {8: 1.15, 12: 1.35},
    "food_beverage":        {4: 1.20, 12: 1.25},
    "fashion_clothing":     {4: 1.15, 11: 1.20},
    "education_supplies":   {8: 1.40, 9: 1.30},
    "financial_services":   {1: 0.90, 6: 1.15},
    "fmcg":                 {12: 1.20, 4: 1.10},
    "tech_software":        {1: 0.92, 6: 1.08},
    "hospitality":          {12: 1.40, 4: 1.25},
    "healthcare":           {1: 1.10, 12: 1.05},  # post-holiday + festive season illness
}


def get_seasonal_multiplier(
    month_number: int,
    industry_key: str | None = None,
    business_seasonality_factor: float = 1.0,
) -> float:
    """
    Return the seasonal demand multiplier for a given simulation month.

    Args:
        month_number:                 simulation month (1-based, can exceed 12)
        industry_key:                 optional business type key for overrides
        business_seasonality_factor:  from BusinessType.seasonality_factor
                                      1.0 = full seasonal effect
                                      0.0 = no seasonality (flat year-round)

    Returns:
        float multiplier (e.g. 1.30 for December peak)
    """
    # Map simulation month to calendar month (1–12)
    calendar_month = ((month_number - 1) % 12) + 1

    base = BASE_SEASONAL_MULTIPLIERS.get(calendar_month, 1.0)

    # Apply industry override if defined for this month
    if industry_key:
        overrides = INDUSTRY_OVERRIDES.get(industry_key.lower().replace(" ", "_"), {})
        if calendar_month in overrides:
            # Blend: base + (override - base) * 0.5 to avoid extreme swings
            override = overrides[calendar_month]
            base = base + (override - base) * 0.6

    # Scale seasonal swing by business_seasonality_factor
    # Factor 1.0 = full swing, 0.5 = half swing, 0.0 = flat
    neutral = 1.0
    swing = base - neutral
    return round(neutral + swing * business_seasonality_factor, 4)


def get_yearly_pattern(
    industry_key: str | None = None,
    business_seasonality_factor: float = 1.0,
) -> list[float]:
    """
    Return 12-month seasonal pattern for charting.
    Used by the analytics dashboard to show seasonality trends.
    """
    return [
        get_seasonal_multiplier(m, industry_key, business_seasonality_factor)
        for m in range(1, 13)
    ]