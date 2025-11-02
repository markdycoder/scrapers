# Separate B2 Upload Service Implementation Guide

## Overview

This guide explains how to implement a **separate upload service** for Backblaze B2 that runs independently from the scraper. This approach maximizes scraping speed while ensuring reliable cloud backups.

## Why Separate Upload Service?

### Performance Benefits

| Approach             | Scraping Time | Upload Time        | Total Time |
| -------------------- | ------------- | ------------------ | ---------- |
| **Inline Uploads**   | ~45-60s       | ~15-20s            | ~60-80s    |
| **Separate Service** | ~45-60s       | Async (background) | ~45-60s    |

**Result**: 25-50% faster scraping, no upload bottlenecks

### Additional Benefits

1. **Resilience**: Upload failures don't affect scraping
2. **Retry Logic**: Can retry failed uploads without re-scraping
3. **Resource Management**: Better CPU/network utilization
4. **Monitoring**: Separate logs and metrics for uploads
5. **Scalability**: Can batch uploads or prioritize certain data

## Architecture

```
┌─────────────────────────────────────────────────┐
│  Scraper (Fast)                                 │
│  ├─ Collect data                                │
│  ├─ Save to local files                         │
│  └─ Update DB (b2_uploaded = false)             │
└─────────────────────────────────────────────────┘
                    ↓
         Local Output Folders
                    ↓
┌─────────────────────────────────────────────────┐
│  Upload Service (Async)                         │
│  ├─ Watch for new folders OR poll database      │
│  ├─ Upload to B2 when detected                  │
│  ├─ Update DB (b2_uploaded = true)              │
│  └─ Handle retries on failure                   │
└─────────────────────────────────────────────────┘
```

## Implementation Options

### Option 1: File System Watcher (Recommended)

Monitors output directories for new scraper runs.

```javascript
// upload-service.js
const chokidar = require("chokidar");
const { uploadFolderToB2 } = require("./src/utils/b2-upload");
const { query } = require("./src/config/database");
const { logInfo, logSuccess, logError } = require("./src/utils/logger");

// B2 Configuration
const b2Config = {
  applicationKeyId: process.env.B2_APPLICATION_KEY_ID,
  applicationKey: process.env.B2_APPLICATION_KEY,
  bucketId: process.env.B2_BUCKET_ID,
  bucketName: process.env.B2_BUCKET_NAME,
};

// Watch scraper output directories
const scraperTypes = ["summary", "member", "betlist", "credit-statement"];
const patterns = scraperTypes.map((type) => `${type}-*/*`);

logInfo("🚀 B2 Upload Service started");
logInfo(`📂 Watching directories: ${scraperTypes.join(", ")}`);

const watcher = chokidar.watch(patterns, {
  ignored: /(^|[\/\\])\../, // ignore dotfiles
  persistent: true,
  ignoreInitial: false,
  depth: 2,
  awaitWriteFinish: {
    stabilityThreshold: 2000,
    pollInterval: 100,
  },
});

// Track processed folders to avoid duplicates
const processedFolders = new Set();

watcher.on("addDir", async (path) => {
  // Only process leaf directories (actual scraper run folders)
  if (!path.match(/-\d{4}-\d{2}-\d{2}T[\d-]+_\d{3}$/)) return;

  if (processedFolders.has(path)) return;
  processedFolders.add(path);

  logInfo(`📁 New scraper output detected: ${path}`);

  try {
    // Extract run info from path
    const folderName = path.split(/[\\\/]/).pop();
    const scraperType = folderName.split("-")[0];
    const runIdMatch = folderName.match(/(2\d{3}-\d{2}-\d{2}T[\d-]+)/);

    if (!runIdMatch) {
      logError(`Invalid folder name format: ${folderName}`);
      return;
    }

    const runId = runIdMatch[1];

    // Check if already uploaded
    const checkResult = await query(
      "SELECT b2_uploaded FROM scrape_runs WHERE run_id = $1",
      [runId]
    );

    if (checkResult.rows.length > 0 && checkResult.rows[0].b2_uploaded) {
      logInfo(`⏭️  Already uploaded: ${runId}`);
      return;
    }

    // Upload to B2
    logInfo(`☁️  Uploading ${scraperType} run ${runId}...`);
    const b2Prefix = generateB2Prefix(scraperType, runId);
    const uploadResult = await uploadFolderToB2(b2Config, path, b2Prefix);

    if (uploadResult.success) {
      // Update database
      await query(
        `UPDATE scrape_runs 
         SET b2_uploaded = true, 
             b2_prefix = $1,
             updated_at = CURRENT_TIMESTAMP 
         WHERE run_id = $2`,
        [b2Prefix, runId]
      );

      logSuccess(`✅ Uploaded successfully: ${runId} → ${b2Prefix}`);
    } else {
      logError(`❌ Upload failed: ${runId}`, uploadResult.error);
    }
  } catch (error) {
    logError(`❌ Upload service error for ${path}`, error);
  }
});

watcher.on("error", (error) => logError("Watcher error:", error));

function generateB2Prefix(scraperType, runId) {
  const date = runId.split("T")[0]; // Extract YYYY-MM-DD
  const [year, month] = date.split("-");
  return `${process.env.B2_FOLDER_PREFIX}${year}-${month}/${date}/5mins/${scraperType}/`;
}

// Graceful shutdown
process.on("SIGINT", () => {
  logInfo("🛑 Shutting down upload service...");
  watcher.close();
  process.exit(0);
});
```

**Install dependency**:

```bash
npm install chokidar
```

### Option 2: Database Polling

Queries database periodically for un-uploaded runs.

```javascript
// upload-service-polling.js
const { query } = require("./src/config/database");
const { uploadFolderToB2 } = require("./src/utils/b2-upload");
const { logInfo, logSuccess, logError } = require("./src/utils/logger");
const path = require("path");

const POLL_INTERVAL = 60000; // Check every 60 seconds

async function processUploads() {
  try {
    // Find all un-uploaded runs
    const result = await query(`
      SELECT run_id, scrape_type, folder_path 
      FROM scrape_runs 
      WHERE b2_uploaded = false 
        AND status = 'success'
        AND folder_path IS NOT NULL
      ORDER BY started_at ASC
      LIMIT 10
    `);

    if (result.rows.length === 0) {
      logInfo("📭 No pending uploads");
      return;
    }

    logInfo(`📦 Found ${result.rows.length} pending uploads`);

    for (const row of result.rows) {
      await uploadRun(row);
    }
  } catch (error) {
    logError("Polling error:", error);
  }
}

async function uploadRun(run) {
  const { run_id, scrape_type, folder_path } = run;

  try {
    logInfo(`☁️  Uploading ${scrape_type} run ${run_id}...`);

    const b2Config = {
      applicationKeyId: process.env.B2_APPLICATION_KEY_ID,
      applicationKey: process.env.B2_APPLICATION_KEY,
      bucketId: process.env.B2_BUCKET_ID,
      bucketName: process.env.B2_BUCKET_NAME,
    };

    const b2Prefix = generateB2Prefix(scrape_type, run_id);
    const uploadResult = await uploadFolderToB2(
      b2Config,
      folder_path,
      b2Prefix
    );

    if (uploadResult.success) {
      await query(
        `UPDATE scrape_runs 
         SET b2_uploaded = true, 
             b2_prefix = $1,
             updated_at = CURRENT_TIMESTAMP 
         WHERE run_id = $2`,
        [b2Prefix, run_id]
      );

      logSuccess(`✅ Uploaded: ${run_id}`);
    } else {
      logError(`❌ Upload failed: ${run_id}`, uploadResult.error);
    }
  } catch (error) {
    logError(`❌ Upload error for ${run_id}`, error);
  }
}

function generateB2Prefix(scraperType, runId) {
  const date = runId.split("T")[0];
  const [year, month] = date.split("-");
  return `${process.env.B2_FOLDER_PREFIX}${year}-${month}/${date}/5mins/${scraperType}/`;
}

// Start polling
logInfo("🚀 B2 Upload Service started (polling mode)");
logInfo(`⏱️  Poll interval: ${POLL_INTERVAL / 1000}s`);

setInterval(processUploads, POLL_INTERVAL);
processUploads(); // Run immediately on start
```

## Running the Upload Service

### Development

```bash
# Option 1: File watcher
node upload-service.js

# Option 2: Database polling
node upload-service-polling.js
```

### Production (PM2)

```bash
# Install PM2
npm install -g pm2

# Start upload service
pm2 start upload-service.js --name "b2-uploader"

# Start with scraper
pm2 start scheduler.js --name "scraper"
pm2 start upload-service.js --name "b2-uploader"

# View logs
pm2 logs b2-uploader

# Monitor
pm2 monit
```

### Production (systemd)

Create `/etc/systemd/system/b2-uploader.service`:

```ini
[Unit]
Description=B2 Upload Service
After=network.target

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/paldo888-scraper
ExecStart=/usr/bin/node upload-service.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl enable b2-uploader
sudo systemctl start b2-uploader
sudo systemctl status b2-uploader
```

## Monitoring

### Check Upload Status

```sql
-- Count pending uploads
SELECT scrape_type, COUNT(*)
FROM scrape_runs
WHERE b2_uploaded = false AND status = 'success'
GROUP BY scrape_type;

-- Recent uploads
SELECT run_id, scrape_type, b2_uploaded, b2_prefix, updated_at
FROM scrape_runs
ORDER BY updated_at DESC
LIMIT 20;

-- Upload success rate
SELECT
  scrape_type,
  COUNT(*) as total_runs,
  SUM(CASE WHEN b2_uploaded THEN 1 ELSE 0 END) as uploaded,
  ROUND(100.0 * SUM(CASE WHEN b2_uploaded THEN 1 ELSE 0 END) / COUNT(*), 2) as upload_rate
FROM scrape_runs
WHERE status = 'success'
GROUP BY scrape_type;
```

### Logs

Upload service logs to same location as scraper:

- `logs/scraper-YYYY-MM-DD.log`

## Error Handling

### Retry Logic

Add retry logic for transient failures:

```javascript
async function uploadWithRetry(config, path, prefix, maxRetries = 3) {
  let attempt = 0;
  let lastError;

  while (attempt < maxRetries) {
    attempt++;
    try {
      logInfo(`Attempt ${attempt}/${maxRetries}: ${prefix}`);
      const result = await uploadFolderToB2(config, path, prefix);

      if (result.success) {
        return result;
      }

      lastError = result.error;
      logError(`Attempt ${attempt} failed:`, lastError);

      // Wait before retry (exponential backoff)
      await new Promise((resolve) =>
        setTimeout(resolve, Math.pow(2, attempt) * 1000)
      );
    } catch (error) {
      lastError = error;
      logError(`Attempt ${attempt} error:`, error);
    }
  }

  return { success: false, error: lastError };
}
```

## Advantages of This Approach

✅ **Speed**: Scraping completes 25-50% faster
✅ **Resilience**: Upload failures don't stop scraping
✅ **Flexibility**: Can pause/resume uploads independently
✅ **Monitoring**: Dedicated logs and metrics
✅ **Scalability**: Can batch uploads or add priority queues
✅ **Cost**: More efficient B2 API usage

## Migration Path

1. ✅ **Phase 1**: Disable inline uploads (`B2_UPLOAD_ENABLED=false`)
2. ⏳ **Phase 2**: Implement upload service (this guide)
3. ⏳ **Phase 3**: Test with historical data
4. ⏳ **Phase 4**: Deploy to production
5. ⏳ **Phase 5**: Monitor and optimize

## Next Steps

1. Choose implementation (file watcher vs polling)
2. Create `upload-service.js` file
3. Test with existing scraper output
4. Add retry logic and error handling
5. Deploy with PM2 or systemd
6. Monitor upload success rate

---

**Status**: Ready to implement
**Priority**: Medium (scraper works fine without it)
**Estimated Time**: 2-4 hours
