# Quick Start: Production Deployment

## TL;DR - Get Scheduler Running in 2 Minutes

```bash
# 1. Install PM2
sudo npm install -g pm2

# 2. Start scheduler
cd /root/pd88-scraper
pm2 start scheduler.js --name paldo888-scheduler

# 3. Make it survive reboots
pm2 save
pm2 startup
# Run the command PM2 outputs

# Done! ✅
```

## Verify It's Working

```bash
# Check status
pm2 status

# Watch logs live
pm2 logs paldo888-scheduler

# Check database has new data
# Should see new scrape_runs every 5 minutes
```

## After Code Updates

```bash
git pull origin main
npm install
pm2 restart paldo888-scheduler
```

## Common Commands

```bash
pm2 status              # Check if running
pm2 logs <name>         # View logs
pm2 restart <name>      # Restart after updates
pm2 stop <name>         # Stop scheduler
pm2 start <name>        # Start scheduler
pm2 delete <name>       # Remove from PM2
```

## Answer to Your Question

**Q: "Does running `node scheduler.js` then closing terminal continuously run?"**

**A: NO! ❌** Closing the terminal will stop the process.

**Solution: Use PM2** ✅

- Keeps running after terminal closes
- Auto-restarts on crashes
- Survives server reboots
- Easy to manage with `pm2` commands

## Why PM2?

| Method              | Survives Terminal Close | Auto-Restart | Survives Reboot | Easy Management |
| ------------------- | ----------------------- | ------------ | --------------- | --------------- |
| `node scheduler.js` | ❌                      | ❌           | ❌              | ❌              |
| `nohup node ...`    | ✅                      | ❌           | ❌              | ❌              |
| `screen`            | ✅                      | ❌           | ❌              | ⚠️              |
| **PM2**             | ✅                      | ✅           | ✅              | ✅              |
| systemd             | ✅                      | ✅           | ✅              | ⚠️              |

**Recommendation:** Use PM2 for Node.js applications. It's the industry standard.
