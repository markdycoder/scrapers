# Backblaze B2 Upload Setup Guide

This guide will walk you through setting up automatic uploads of your scraped data to Backblaze B2 cloud storage.

## Why Use B2 Upload?

- **Automatic Backup**: All scraped data (JSON + PDF) is automatically backed up to the cloud
- **Remote Access**: Access your data from anywhere
- **Cost-Effective**: Backblaze B2 is one of the most affordable cloud storage options
- **Optional**: Upload is disabled by default - enable it when you're ready

## Step 1: Create a Backblaze Account

1. Go to [backblaze.com](https://www.backblaze.com/b2/sign-up.html)
2. Sign up for a free account (10 GB free storage)
3. Verify your email address
4. Log in to your Backblaze account

## Step 2: Create a B2 Bucket

1. In the Backblaze web console, navigate to **"Buckets"** in the left sidebar
2. Click **"Create a Bucket"**
3. Configure your bucket:
   - **Bucket Name**: Choose a unique name (e.g., `paldo888-scraper-data`)
   - **Files in Bucket**: Select **"Private"** (recommended for security)
   - **Object Lock**: Leave disabled
   - **Default Encryption**: Optional, enable if you need extra security
4. Click **"Create a Bucket"**
5. **Note down your Bucket Name** - you'll need it later

## Step 3: Get Your Bucket ID

1. In the Buckets page, click on your newly created bucket
2. On the bucket details page, look for **"Bucket ID"**
3. Copy the Bucket ID (format: `xxxxxxxxxxxxxxxxxx`)
4. **Save this ID** - you'll need it for configuration

## Step 4: Create Application Keys

1. In the left sidebar, click on **"App Keys"** (under Account)
2. Scroll down to **"Add a New Application Key"** section
3. Configure the key:
   - **Name of Key**: Give it a descriptive name (e.g., `paldo888-scraper-key`)
   - **Allow access to Bucket(s)**: Select your bucket from the dropdown
   - **Type of Access**: Select **"Read and Write"**
   - **Allow List All Bucket Names**: Check this box
   - **File name prefix**: Leave empty (or set a prefix if you want)
   - **Duration**: Leave empty for unlimited duration
4. Click **"Create New Key"**
5. **IMPORTANT**: You'll see your credentials **only once**:
   - **keyID** (Application Key ID) - starts with numbers/letters
   - **applicationKey** - long string of random characters
6. **Copy both values immediately** and save them securely

⚠️ **Warning**: The `applicationKey` is shown only once! If you lose it, you'll need to create a new key.

## Step 5: Configure Your Scraper

1. Open your `.env` file in the project root
2. Add the following B2 configuration:

```bash
# Backblaze B2 Configuration
B2_UPLOAD_ENABLED=true
B2_APPLICATION_KEY_ID=your_key_id_here
B2_APPLICATION_KEY=your_application_key_here
B2_BUCKET_ID=your_bucket_id_here
B2_BUCKET_NAME=paldo888-scraper-data
B2_FOLDER_PREFIX=paldo888-scraper/
```

3. Replace the placeholder values:
   - `B2_APPLICATION_KEY_ID`: Paste your keyID from Step 4
   - `B2_APPLICATION_KEY`: Paste your applicationKey from Step 4
   - `B2_BUCKET_ID`: Paste your Bucket ID from Step 3
   - `B2_BUCKET_NAME`: Enter your bucket name from Step 2
   - `B2_FOLDER_PREFIX`: Optional prefix for organizing files (default: `paldo888-scraper/`)

4. Save the `.env` file

## Step 6: Test the Upload

Run a scraper to test the B2 upload functionality:

```bash
npm run scrape:summary
```

You should see output like:

```
📦 Starting B2 upload process...
   Local folder: summary-2025-10-08/summary-2025-10-08T10-30-00-123Z
   B2 bucket: paldo888-scraper-data
   B2 prefix: paldo888-scraper/

🔐 Authorizing with Backblaze B2...
✅ B2 authorization successful

📁 Found 2 file(s) to upload
   📤 Uploading: paldo888-scraper/summary-2025-10-08/summary-2025-10-08T10-30-00-123Z/summary-2025-10-08T10-30-00-123Z.json (15.23 KB)
   ✅ Uploaded successfully
   📤 Uploading: paldo888-scraper/summary-2025-10-08/summary-2025-10-08T10-30-00-123Z/summary-page-2025-10-08T10-30-00-123Z.pdf (142.56 KB)
   ✅ Uploaded successfully

==================================================
📊 Upload Summary:
   ✅ Successful: 2
   📦 Total: 2
==================================================
```

## Step 7: Verify in Backblaze

1. Go back to the Backblaze web console
2. Navigate to **"Buckets"** and click on your bucket
3. Click **"Browse Files"**
4. You should see your uploaded files in the folder structure:
   ```
   paldo888-scraper/
   ├── summary-2025-10-08/
   │   └── summary-2025-10-08T10-30-00-123Z/
   │       ├── summary-2025-10-08T10-30-00-123Z.json
   │       └── summary-page-2025-10-08T10-30-00-123Z.pdf
   ```

## Configuration Options

### Enable/Disable Upload

To disable B2 upload without removing your credentials:

```bash
B2_UPLOAD_ENABLED=false
```

To re-enable:

```bash
B2_UPLOAD_ENABLED=true
```

### Change Upload Location

You can organize your files differently by changing the `B2_FOLDER_PREFIX`:

```bash
# Default - organizes by scraper name
B2_FOLDER_PREFIX=paldo888-scraper/

# Organize by environment
B2_FOLDER_PREFIX=production/

# No prefix - upload to bucket root
B2_FOLDER_PREFIX=
```

## File Organization in B2

The scraper automatically creates a hierarchical folder structure in B2:

```
{B2_FOLDER_PREFIX}/
├── summary-YYYY-MM-DD/
│   ├── summary-TIMESTAMP-1/
│   │   ├── summary-TIMESTAMP-1.json
│   │   └── summary-page-TIMESTAMP-1.pdf
│   └── summary-TIMESTAMP-2/
│       ├── summary-TIMESTAMP-2.json
│       └── summary-page-TIMESTAMP-2.pdf
├── member-YYYY-MM-DD/
│   └── member-TIMESTAMP/
│       ├── member-TIMESTAMP.json
│       └── member-page-TIMESTAMP.pdf
└── betlist-YYYY-MM-DD/
    └── betlist-TIMESTAMP/
        ├── betlist-TIMESTAMP.json
        └── betlist-page-TIMESTAMP.pdf
```

## Troubleshooting

### Upload Fails with "Authorization Failed"

**Problem**: Invalid credentials or expired key

**Solution**: 
1. Verify your `B2_APPLICATION_KEY_ID` and `B2_APPLICATION_KEY` are correct
2. Make sure the key hasn't been deleted in Backblaze console
3. Create a new application key if needed

### Upload Fails with "Bucket Not Found"

**Problem**: Incorrect bucket ID or name

**Solution**:
1. Check your `B2_BUCKET_ID` matches exactly (case-sensitive)
2. Verify the bucket exists in your Backblaze account
3. Ensure the application key has access to this bucket

### Upload Fails with "Access Denied"

**Problem**: Application key doesn't have write permissions

**Solution**:
1. Go to Backblaze console → App Keys
2. Delete the old key
3. Create a new key with **"Read and Write"** access
4. Update your `.env` file with the new credentials

### Slow Upload Speeds

**Problem**: Large PDF files taking too long to upload

**Solution**:
- This is normal for large files
- Backblaze B2 has no bandwidth limits, but your internet speed applies
- Consider running scrapers during off-peak hours
- The upload happens in the background and won't affect scraping

### Files Not Appearing in B2

**Problem**: Upload shows success but files aren't visible

**Solution**:
1. Wait a minute and refresh the Backblaze file browser
2. Check the correct folder path (including your `B2_FOLDER_PREFIX`)
3. Verify the bucket privacy settings (private files need authentication to view)

## Cost Considerations

Backblaze B2 is very affordable:

- **Storage**: $0.005/GB/month (first 10 GB free)
- **Download**: First 1 GB/day is free, then $0.01/GB
- **API Calls**: Free for most operations

**Example Cost Calculation**:
- If you scrape 3 times per day (3 MB of data per run)
- Monthly data: ~270 MB
- **Monthly cost**: $0.001 (basically free with the 10 GB free tier)

## Security Best Practices

1. **Never commit `.env` file** - it's already in `.gitignore`
2. **Use private buckets** - don't make your data publicly accessible
3. **Rotate keys regularly** - create new application keys every 6-12 months
4. **Limit key scope** - only grant access to the specific bucket needed
5. **Use encryption** - enable bucket encryption for sensitive data
6. **Monitor access** - regularly check the Backblaze activity logs

## Additional Features

### Download Files from B2

You can download files using the Backblaze CLI or web interface:

1. **Web Interface**: Browse files → Click on file → Download
2. **CLI Tool**: Install `b2` CLI for bulk downloads
3. **API**: Use the B2 API directly for automation

### Lifecycle Rules

Set up automatic file deletion for old data:

1. Go to your bucket settings
2. Navigate to **"Lifecycle Settings"**
3. Create a rule to delete files older than X days
4. This helps manage storage costs automatically

### Backup Multiple Environments

Use different folder prefixes for different environments:

```bash
# Production
B2_FOLDER_PREFIX=production/

# Development
B2_FOLDER_PREFIX=development/

# Testing
B2_FOLDER_PREFIX=testing/
```

## Next Steps

Now that B2 upload is configured:

1. ✅ Run all scrapers and verify uploads work
2. ✅ Set up scheduled tasks (see `CRON-SETUP.md`)
3. ✅ Configure lifecycle rules in B2 for automatic cleanup
4. ✅ Monitor your storage usage in Backblaze console
5. ✅ Consider enabling bucket encryption for security

## Support

- **Backblaze Documentation**: https://www.backblaze.com/b2/docs/
- **Backblaze Support**: https://help.backblaze.com/
- **B2 SDK for Node.js**: https://github.com/yakovkhalinsky/backblaze-b2

---

**🎉 Congratulations!** Your scraper is now automatically backing up all data to Backblaze B2 cloud storage.
