/**
 * PM2 Ecosystem Config — GRS Scraper
 *
 * Start:   pm2 start ecosystem.config.cjs
 * Stop:    pm2 stop grs-scraper
 * Restart: pm2 restart grs-scraper
 * Logs:    pm2 logs grs-scraper
 * Status:  pm2 status
 * Save:    pm2 save   (persist across reboots)
 * Startup: pm2 startup  (then run the printed command as root)
 *
 * NOTE: This file MUST stay .cjs — the package uses "type":"module" (ESM)
 * so a .js extension would break PM2's require() call.
 */

module.exports = {
  apps: [
    {
      // ── Identity ──────────────────────────────────────────────────────────
      name: "grs-scraper",
      script: "scheduler-parallel.js",
      args: "--site=grs",

      // ── Runtime ───────────────────────────────────────────────────────────
      interpreter: "node",
      // Node flags: increase heap for large member-report payloads,
      // enable ESM source-maps for readable stack traces in logs
      node_args: "--max-old-space-size=1024 --enable-source-maps",

      // ── Working directory & env file ──────────────────────────────────────
      // PM2 loads the process from this directory; dotenv picks up .env here
      cwd: "./",

      // ── Instances ─────────────────────────────────────────────────────────
      // Single instance only — the scheduler owns one Chromium browser.
      // Running multiple instances would cause auth lock contention.
      instances: 1,
      exec_mode: "fork",

      // ── Restart policy ────────────────────────────────────────────────────
      autorestart: true, // restart on crash
      watch: false, // never watch files — restarts would interrupt scrapes
      max_restarts: 10, // give up after 10 rapid crashes (avoids spam)
      min_uptime: "30s", // a process that dies in < 30s counts as a crash
      restart_delay: 5000, // wait 5 s between restart attempts (ms)
      exp_backoff_restart_delay: 100, // exponential back-off on repeated crashes

      // ── Logging ───────────────────────────────────────────────────────────
      // PM2 captures stdout/stderr separately; merge them into one stream
      // so log entries stay in chronological order.
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      out_file: "./logs/pm2-out.log",
      error_file: "./logs/pm2-err.log",
      // Rotate logs when they exceed 10 MB (requires pm2-logrotate module)
      // Install once: pm2 install pm2-logrotate

      // ── Environment ───────────────────────────────────────────────────────
      // Variables here supplement (not replace) what's in .env.
      // Sensitive credentials should stay in the .env file, not here.
      env: {
        NODE_ENV: "production",
      },

      // ── Playwright / Chromium on Linux ────────────────────────────────────
      // Uncomment if the production server is headless Linux and Chromium
      // needs DISPLAY or a larger /dev/shm allocation.
      // env: {
      //   NODE_ENV: "production",
      //   DISPLAY: ":0",
      // },

      // ── Kill signal ───────────────────────────────────────────────────────
      // The scheduler listens for SIGTERM and shuts down gracefully
      // (closes browser, drains DB pool, cancels cron jobs).
      kill_timeout: 15000, // wait up to 15 s for graceful shutdown before SIGKILL
      listen_timeout: 10000,
    },
  ],
};
