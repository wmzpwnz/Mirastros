from types import SimpleNamespace

from app.core.access_control import FeatureAccessControl
from app.models.user import SubscriptionTier


def test_freemium_can_access_base_natal_chart_without_daily_limit():
    user = SimpleNamespace(subscription_tier=SubscriptionTier.FREEMIUM)

    assert FeatureAccessControl.check_feature_access(user, "natal_chart") is True
    assert "natal_chart" not in FeatureAccessControl.FREEMIUM_LIMITS
