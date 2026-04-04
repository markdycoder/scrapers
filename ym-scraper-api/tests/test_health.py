def test_healthcheck_returns_ok(client, fake_database):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "connected",
        "app": "Daily Win/Loss API",
    }
    assert fake_database.ping_calls == 1