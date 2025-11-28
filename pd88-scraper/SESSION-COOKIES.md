# Session Cookies Workflow

Automating PD888 now supports resuming an authenticated browser session when a valid cookie jar is provided. Follow the steps below to keep the scraper running without solving the Turnstile captcha every minute.

## 1. Export cookies after a manual login

1. Launch Chrome (or any Chromium browser) and sign in to `https://pd888.nigaxo.com` manually.
2. Open **DevTools → Application → Storage → Cookies**.
3. Select the `pd888.nigaxo.com` domain and multi-select the rows you need (at minimum `laravel_session`, `XSRF-TOKEN`, and any Cloudflare cookies).
4. Right-click and choose **Copy → Copy value** or use an extension such as "Cookie-Editor" to export as JSON.
5. Paste the array into `.sessions/cookies.json` in this repository:

```json
[
  {
    "name": "XSRF-TOKEN",
    "value": "...",
    "domain": "pd888.nigaxo.com",
    "path": "/",
    "expires": 1764120650.756865,
    "httpOnly": false,
    "secure": true,
    "sameSite": "None"
  }
]
```

> **Tip:** `.sessions/` stays out of git history. If you want to keep multiple cookie backups, store them in that folder and point the scraper to the right file via the env var below.

## 2. (Optional) Use a custom cookie path

Set `PLAYWRIGHT_COOKIES_PATH` in `.env` if you store the exported JSON somewhere else:

```
PLAYWRIGHT_COOKIES_PATH=C:\\secure\\pd888\\cookies.json
```

## 3. Refresh schedule

- Re-export whenever the site logs you out (typically every few hours/days depending on PD888 policies).
- The scraper logs `🍪 Loaded X preloaded cookie(s)` when it detects a valid file, and `✅ Session restored via cookies` once the dashboard opens without asking for credentials.
- If cookies expire, the scraper automatically falls back to the standard login + captcha flow.

## 4. Security notes

- Treat `.sessions/cookies.json` like credentials; do not commit it or share it.
- Delete old cookie files when rotating credentials to avoid confusion.
- Only store cookies on encrypted drives if this runs on a shared server.
