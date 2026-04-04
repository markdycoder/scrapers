from datetime import date


def test_list_daily_winloss_returns_paginated_records(client, fake_repository):
    response = client.get("/api/v1/daily-winloss")

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["limit"] == 25
    assert payload["offset"] == 0
    assert payload["latest_only"] is True
    assert payload["items"][0]["register"] == 8
    assert payload["items"][0]["raw_data"] is None
    assert fake_repository.list_calls[0]["latest_only"] is True


def test_list_daily_winloss_includes_raw_data_and_clamps_limit(client, fake_repository):
    response = client.get(
        "/api/v1/daily-winloss?include_raw=true&limit=999&currency=php"
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["limit"] == 100
    assert payload["items"][0]["raw_data"]["redeposit"] == "26 / 12,150.00"
    assert fake_repository.list_calls[0]["currency"] == "PHP"
    assert fake_repository.list_calls[0]["limit"] == 100


def test_summary_returns_aggregated_payload(client, fake_repository):
    response = client.get(
        "/api/v1/daily-winloss/summary?currency=php&start_date=2026-03-01&end_date=2026-03-31"
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["currency"] == "PHP"
    assert payload["latest_only"] is True
    assert payload["register"] == 8
    assert fake_repository.summary_calls[0]["currency"] == "PHP"
    assert fake_repository.summary_calls[0]["start_date"] == date(2026, 3, 1)


def test_list_daily_winloss_rejects_invalid_date_range(client):
    response = client.get(
        "/api/v1/daily-winloss?start_date=2026-03-31&end_date=2026-03-01"
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "start_date cannot be after end_date"


def test_get_latest_daily_winloss_returns_not_found(client, fake_repository):
    fake_repository.latest_record = None

    response = client.get("/api/v1/daily-winloss/latest")

    assert response.status_code == 404
    assert response.json()["detail"] == "No daily win/loss records found"


def test_get_daily_winloss_by_date_returns_not_found(client, fake_repository):
    fake_repository.record_by_date = None

    response = client.get("/api/v1/daily-winloss/2026-03-21")

    assert response.status_code == 404
    assert response.json()["detail"] == "No daily win/loss record found for 2026-03-21"