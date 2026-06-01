// PM2 Ecosystem Configuration for Betlist Historical Backfill
// Usage: pm2 start ecosystem-betlist-backfill.config.cjs --env production

module.exports = {
  apps: [
    {
      name: "betlist-backfill",
      script: "betlist.js",
      interpreter: "node",
      args: [
        "2026-01-07 00:00:00",
        "2026-01-07 23:59:59",
        "--limit=1000",
        "--throttle=100",
        "--daily-until-today",
      ],
      env: {
        NODE_ENV: "development",
      },
      env_production: {
        NODE_ENV: "production",
      },
      autorestart: false,
      watch: false,
      ignore_watch: ["node_modules", "output", "*.log", "*.png", "*.json"],
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      error_file: "./logs/pm2-betlist-backfill-error.log",
      out_file: "./logs/pm2-betlist-backfill-out.log",
      merge_logs: true,
      kill_timeout: 10000,
      wait_ready: false,
      shutdown_with_message: true,
      max_memory_restart: "1G",
      node_args: "--max-old-space-size=1024",
    },
  ],
};
