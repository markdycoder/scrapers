# Member Report — Dashboard Query Reference

Base URL: `GET /api/grs/member-report/top`

---

## Table 1 — Top WD/DP Ratio (Active Players)

> Members who withdrew the most relative to their deposits.
> Highest ratio = biggest winner relative to money in.
> Active players only (`deposit_count > 0`).

```
GET /api/grs/member-report/top?sort_by=wd_dp_ratio&order=desc&active_only=true&limit=20
```

| Param         | Value         |
| ------------- | ------------- |
| `sort_by`     | `wd_dp_ratio` |
| `order`       | `desc`        |
| `active_only` | `true`        |
| `limit`       | `20`          |

Key response fields: `deposit_count`, `deposit_amount`, `withdraw_count`, `withdraw_amount`, `wd_dp_ratio`

---

## Table 2 — Top Winners by WinLoss

> Members with the highest net win/loss (most positive = biggest winners).

```
GET /api/grs/member-report/top?sort_by=winloss&order=desc&limit=20
```

| Param     | Value     |
| --------- | --------- |
| `sort_by` | `winloss` |
| `order`   | `desc`    |
| `limit`   | `20`      |

Key response fields: `winloss`, `stake`, `deposit_amount`, `withdraw_amount`

---

## Table 3 — Top Losers by WinLoss

> Members with the lowest (most negative) net win/loss.

```
GET /api/grs/member-report/top?sort_by=winloss&order=asc&limit=20
```

| Param     | Value     |
| --------- | --------- |
| `sort_by` | `winloss` |
| `order`   | `asc`     |
| `limit`   | `20`      |

Key response fields: `winloss`, `stake`, `deposit_amount`, `withdraw_amount`

---

## Table 4 — Top 3 Positive WinLoss (Winners Only, Full Details)

> Top 3 players with a positive winloss only. Excludes any member
> with zero or negative winloss.

```
GET /api/grs/member-report/top?sort_by=winloss&order=desc&min_winloss=0&limit=3
```

| Param         | Value     |
| ------------- | --------- |
| `sort_by`     | `winloss` |
| `order`       | `desc`    |
| `min_winloss` | `0`       |
| `limit`       | `3`       |

Key response fields: `member_id`, `username`, `vip_level`, `deposit_amount`, `withdraw_amount`, `stake`, `winloss`, `wd_dp_ratio`

---

## All Query Parameters Reference

| Param         | Type    | Default          | Description                                                                                             |
| ------------- | ------- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| `sort_by`     | string  | `deposit_amount` | `deposit_amount`, `withdraw_amount`, `stake`, `winloss`, `bonus_amount`, `rebate_amount`, `wd_dp_ratio` |
| `order`       | string  | `desc`           | `asc` or `desc`                                                                                         |
| `limit`       | integer | `50`             | 1–500                                                                                                   |
| `offset`      | integer | `0`              | Pagination offset                                                                                       |
| `site`        | string  | `grs`            | `grs`, `yume`, `psm`                                                                                    |
| `active_only` | boolean | `false`          | Filter to members with `deposit_count > 0`                                                              |
| `min_winloss` | float   | _(none)_         | Only include members with `winloss >= value`. Use `0` for winners only.                                 |

---

## Notes

- `wd_dp_ratio` = `withdraw_amount / deposit_amount`. Members with zero deposits are sorted last (`NULLS LAST`).
- `min_winloss=0` filters out losers and break-even members before sorting.
- All queries read from the latest `status = 'complete'` snapshot for the given `site` and today's date.
- Add `&site=yume` or `&site=psm` to any query to switch sites.
