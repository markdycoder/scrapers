// PM2 Ecosystem Configuration for Parallel Yume Scraper
// Usage: pm2 start ecosystem-parallel.config.cjs

module.exports = {
  apps: [
    {
      name: "yume-scraper-parallel",
      script: "scheduler-parallel.js",
      interpreter: "node",
      // Parallel execution: summary every 1 minute, agent-winloss every 5 minutes
      // Both run in the same browser session for optimal performance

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
      min_uptime: "30s", // Increased for browser startup + session load
      restart_delay: 5000, // 5 seconds between restarts

      // Watch for file changes (disable in production)
      watch: false,

      // Ignore these directories
      ignore_watch: ["node_modules", "output", "*.log", "*.png", "*.json"],

      // Logs
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      error_file: "./logs/pm2-parallel-error.log",
      out_file: "./logs/pm2-parallel-out.log",
      merge_logs: true,

      // Process management
      kill_timeout: 10000, // 10 seconds for graceful shutdown (browser cleanup)
      wait_ready: false,
      shutdown_with_message: true,

      // Memory management
      max_memory_restart: "1G", // Restart if memory exceeds 1GB (persistent browser)

      // Advanced features
      cron_restart: "", // Leave empty - using node-cron internally
      exp_backoff_restart_delay: 100,

      // Node.js options
      node_args: "--max-old-space-size=1024", // Max heap size 1GB
    },
  ],
};
