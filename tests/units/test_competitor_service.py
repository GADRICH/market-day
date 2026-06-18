"""
tests/unit/test_competitor_service.py

Tests for competitor AI beyond single-month decisions:
  - Personality mix always includes AGGRESSIVE + CONSERVATIVE
  - Starting prices reflect personality offsets
  - Aggression evolves on sustained share loss
  - Announcements fire on significant price cuts
  - Player behaviour profile reads decisions correctly
"""

import pytest
from unittest.mock import MagicMock, patch
from app.models.competitor import CompetitorPersonality
from app.services.competitor_service import CompetitorService


class TestPersonalityMix:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_always_includes_aggressive(self, service):
        for _ in range(20):   # randomised — run many times
            mix = service._select_personality_mix(3)
            assert CompetitorPersonality.AGGRESSIVE in mix

    def test_always_includes_conservative(self, service):
        for _ in range(20):
            mix = service._select_personality_mix(3)
            assert CompetitorPersonality.CONSERVATIVE in mix

    def test_count_respected(self, service):
        for count in [2, 3, 4, 5]:
            mix = service._select_personality_mix(count)
            assert len(mix) == count

    def test_minimum_two_competitors(self, service):
        mix = service._select_personality_mix(2)
        assert CompetitorPersonality.AGGRESSIVE in mix
        assert CompetitorPersonality.CONSERVATIVE in mix

    def test_no_duplicates_in_mix(self, service):
        for _ in range(20):
            mix = service._select_personality_mix(4)
            assert len(mix) == len(set(mix))


class TestStartingPriceOffsets:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_aggressive_starts_below_player(self, service):
        for _ in range(20):
            offset = service._starting_price_offset(CompetitorPersonality.AGGRESSIVE)
            assert offset < 1.0

    def test_innovative_starts_above_player(self, service):
        for _ in range(20):
            offset = service._starting_price_offset(CompetitorPersonality.INNOVATIVE)
            assert offset > 1.0

    def test_conservative_starts_near_player(self, service):
        for _ in range(20):
            offset = service._starting_price_offset(CompetitorPersonality.CONSERVATIVE)
            assert 0.90 <= offset <= 1.10

    def test_niche_commands_premium(self, service):
        for _ in range(20):
            offset = service._starting_price_offset(CompetitorPersonality.NICHE)
            assert offset >= 1.05


class TestAggressionEvolution:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_sustained_share_loss_increases_aggression(self, service):
        comp = MagicMock()
        comp.aggression_level = 3
        comp.personality = CompetitorPersonality.CONSERVATIVE

        service._check_personality_evolution(comp, share_delta=-5.0, month_number=8)
        assert comp.aggression_level == 4

    def test_aggression_capped_at_5(self, service):
        comp = MagicMock()
        comp.aggression_level = 5
        comp.personality = CompetitorPersonality.AGGRESSIVE

        service._check_personality_evolution(comp, share_delta=-10.0, month_number=8)
        assert comp.aggression_level == 5

    def test_share_gain_reduces_aggression(self, service):
        comp = MagicMock()
        comp.aggression_level = 4
        comp.personality = CompetitorPersonality.AGGRESSIVE

        service._check_personality_evolution(comp, share_delta=+5.0, month_number=8)
        assert comp.aggression_level == 3

    def test_aggression_floor_at_1(self, service):
        comp = MagicMock()
        comp.aggression_level = 1
        comp.personality = CompetitorPersonality.CONSERVATIVE

        service._check_personality_evolution(comp, share_delta=+10.0, month_number=8)
        assert comp.aggression_level == 1

    def test_small_delta_no_change(self, service):
        comp = MagicMock()
        comp.aggression_level = 3
        comp.personality = CompetitorPersonality.CONSERVATIVE

        service._check_personality_evolution(comp, share_delta=+1.0, month_number=8)
        assert comp.aggression_level == 3


class TestAnnouncements:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_large_price_cut_generates_announcement(self, service):
        comp = MagicMock()
        comp.id = 1
        comp.name = "FastMart"
        comp.current_market_share_pct = 30.0

        action = {
            "competitor_id": 1,
            "old_price": 2_500.0,
            "new_price": 2_200.0,   # -12% cut
            "action": "Undercut",
        }
        result = service._generate_announcement(
            comp, action, share_delta=0.0,
            player_price=2_500.0, month_number=8
        )
        assert result is not None
        assert "FastMart" in result["title"]
        assert result["is_positive"] is False

    def test_small_price_change_no_announcement(self, service):
        comp = MagicMock()
        comp.id = 2
        comp.name = "TechNova"
        comp.current_market_share_pct = 25.0

        action = {
            "competitor_id": 2,
            "old_price": 3_100.0,
            "new_price": 3_120.0,   # +0.6% — insignificant
            "action": "No change",
        }
        result = service._generate_announcement(
            comp, action, share_delta=0.0,
            player_price=2_500.0, month_number=8
        )
        assert result is None

    def test_large_share_gain_generates_announcement(self, service):
        comp = MagicMock()
        comp.id = 3
        comp.name = "SwiftDeal"
        comp.current_market_share_pct = 35.0

        action = {
            "competitor_id": 3,
            "old_price": 2_400.0,
            "new_price": 2_400.0,
            "action": "No price change",
        }
        result = service._generate_announcement(
            comp, action, share_delta=+6.5,   # gained 6.5%
            player_price=2_500.0, month_number=8
        )
        assert result is not None
        assert "surges" in result["title"].lower()

    def test_announcement_has_required_fields(self, service):
        comp = MagicMock()
        comp.id = 4
        comp.name = "RapidEdge"
        comp.current_market_share_pct = 20.0

        action = {
            "competitor_id": 4,
            "old_price": 2_500.0,
            "new_price": 2_000.0,   # -20%
            "action": "Deep undercut",
        }
        result = service._generate_announcement(
            comp, action, share_delta=0.0,
            player_price=2_500.0, month_number=5
        )
        required_fields = ["code", "title", "description", "category", "severity", "is_positive"]
        for field in required_fields:
            assert field in result, f"Missing field: {field}"


class TestInnovativeQualityGrowth:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_innovative_quality_grows_over_time(self, service):
        comp = MagicMock()
        comp.personality = CompetitorPersonality.INNOVATIVE

        month_6  = service._current_quality_tier(comp, 6)
        month_12 = service._current_quality_tier(comp, 12)
        month_24 = service._current_quality_tier(comp, 24)

        assert month_12 > month_6
        assert month_24 > month_12

    def test_innovative_quality_capped_at_10(self, service):
        comp = MagicMock()
        comp.personality = CompetitorPersonality.INNOVATIVE

        quality = service._current_quality_tier(comp, 100)
        assert quality <= 10

    def test_aggressive_starts_low_quality(self, service):
        comp = MagicMock()
        comp.personality = CompetitorPersonality.AGGRESSIVE

        quality = service._current_quality_tier(comp, 1)
        assert quality < 5

    def test_niche_starts_high_quality(self, service):
        comp = MagicMock()
        comp.personality = CompetitorPersonality.NICHE

        quality = service._current_quality_tier(comp, 1)
        assert quality >= 7


class TestMarketingIntensity:

    @pytest.fixture
    def service(self):
        return CompetitorService()

    def test_aggressive_has_high_marketing(self, service):
        assert service._marketing_intensity(
            CompetitorPersonality.AGGRESSIVE
        ) == "high"

    def test_conservative_has_low_marketing(self, service):
        assert service._marketing_intensity(
            CompetitorPersonality.CONSERVATIVE
        ) == "low"

    def test_all_personalities_have_valid_intensity(self, service):
        valid = {"low", "medium", "high"}
        for personality in CompetitorPersonality:
            intensity = service._marketing_intensity(personality)
            assert intensity in valid