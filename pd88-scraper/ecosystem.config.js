/**
 * PM2 Ecosystem Configuration
 * Production deployment configuration for PD888 scraper scheduler
 *
 * Usage:
 *   pm2 start ecosystem.config.js
 *   pm2 restart ecosystem.config.js
 *   pm2 stop ecosystem.config.js
 *   pm2 delete ecosystem.config.js
 */

module.exports = {
  apps: [
    {
      name: "paldo888-scheduler",
      script: "./scheduler.js",
      instances: 1, // Run single instance (cron should not run multiple times)
      exec_mode: "fork", // Use 'fork' mode for single instance
      autorestart: true, // Auto-restart if crashes
      watch: false, // Don't watch for file changes in production
      max_memory_restart: "1.5G", // Restart if memory exceeds 1.5GB (increased for persistent browser + 4 parallel scrapers)

      // Environment variables
      env: {
        NODE_ENV: "production",
      },

      // Load .env file
      env_file: ".env",

      // Logging
      error_file: "./logs/pm2-error.log",
      out_file: "./logs/pm2-out.log",
      log_file: "./logs/pm2-combined.log",
      time: true, // Add timestamps to logs
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",

      // Merge logs (combine out and err into one file)
      merge_logs: true,

      // Log rotation settings
      max_log_size: "50M", // Rotate logs when they reach 50MB
      log_rotate_interval: "1d", // Rotate daily

      // Auto-restart settings
      min_uptime: "60s", // Min uptime before considering it started (increased for browser startup + session load)
      max_restarts: 10, // Max restarts within restart_delay
      restart_delay: 5000, // Delay between restarts (5s)

      // Exponential backoff restart delay
      exp_backoff_restart_delay: 100,

      // Cron restart (OPTIONAL - enable if you experience memory leaks after weeks of uptime)
      // Daily restart at 3:00 AM (between scraper runs at :00 and :05)
      // Uncomment if you notice memory growth or performance degradation over time
      // cron_restart: "0 3 * * *",

      // Kill timeout (time to wait for graceful shutdown before force kill)
      kill_timeout: 10000, // 10 seconds (increased for browser cleanup)

      // Listen for shutdown signals
      listen_timeout: 3000,

      // Node.js options
      node_args: "--max-old-space-size=2048", // Max heap size 2GB
    },
  ],
};
