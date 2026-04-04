from app.core.features import discover_feature_definitions


def test_feature_discovery_includes_daily_winloss():
    features = {feature.name: feature for feature in discover_feature_definitions()}

    assert "daily_winloss" in features
    assert features["daily_winloss"].router.prefix == "/daily-winloss"