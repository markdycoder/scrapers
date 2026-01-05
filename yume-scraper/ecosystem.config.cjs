// PM2 Ecosystem Configuration for Yume Agent Winloss Scraper
// Usage: pm2 start ecosystem.config.cjs

module.exports = {
  apps: [
    {
      name: "yume-scraper-scheduler",
      script: "scheduler.js",
      interpreter: "node",
      // Schedules are configured inside scheduler.js:
      // - summary: Every minute (HIGH priority)
      // - agent-winloss: Every 5 minutes (NORMAL priority)
      // Environment variables (can also use .env file)
      env: {
        NODE_ENV: "development",
      },
      env_production: {
        NODE_ENV: "production",
      },
      // Auto-restart configuration
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      restart_delay: 1000, // 1 second between restarts
      // Watch for file changes (disable in production)
      watch: false,
      // Ignore these directories
      ignore_watch: ["node_modules", "output", "*.log", "*.png"],
      // Logs
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      error_file: "./logs/pm2-error.log",
      out_file: "./logs/pm2-out.log",
      merge_logs: true,
      // Process management
      kill_timeout: 5000,
      wait_ready: false,
      shutdown_with_message: true,
      // Advanced features
      cron_restart: "", // Leave empty - using node-cron internally
      exp_backoff_restart_delay: 100,
    },
  ],
};
