# Database Connection Troubleshooting Guide

## Error: Connection Timeout

```
Error: Connection terminated due to connection timeout
```

This error occurs when the application cannot connect to the database within the timeout period. Common causes and solutions:

## Solution 1: Enable SSL for Managed Databases

Managed databases (Linode/Akamai, AWS RDS, Azure, etc.) typically require SSL connections.

### Update `.env` file:

```bash
# For Linode/Akamai Managed PostgreSQL
DB_HOST=a368124-akamai-prod-3023287-default.g2a.akamaidb.net
DB_PORT=20678
DB_NAME=defaultdb
DB_USER=akmadmin
DB_PASSWORD=REDACTED

# Enable SSL (REQUIRED for managed databases)
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false

# Increase timeout for cloud databases
DB_CONNECT_TIMEOUT=60000
```

**Why `DB_SSL_REJECT_UNAUTHORIZED=false`?**
Many managed databases use self-signed certificates. Setting this to `false` allows the connection to proceed without verifying the certificate authority.

## Solution 2: Whitelist Server IP in Database Firewall

### For Linode/Akamai:

1. Log into Linode Cloud Manager
2. Navigate to **Databases** → Your Database
3. Go to **Settings** → **Access Controls**
4. Add your Ubuntu server's public IP address
5. Save changes and wait 1-2 minutes for propagation

**Find your server's public IP:**

```bash
curl ifconfig.me
# or
curl icanhazip.com
```

## Solution 3: Test Connection with psql

Before running migrations, test the raw connection:

```bash
# Test connection with SSL
psql "postgresql://akmadmin:REDACTED@a368124-akamai-prod-3023287-default.g2a.akamaidb.net:20678/defaultdb?sslmode=require"
```

**Expected output:**

```
defaultdb=>
```

**If you see this, connection works!** The issue is in the Node.js configuration.

## Solution 4: Verify Environment Variables on Server

```bash
# Check .env file exists
cat /root/pd88-scraper/.env

# Verify DB_SSL is set
grep DB_SSL /root/pd88-scraper/.env

# Should show:
# DB_SSL=true
# DB_SSL_REJECT_UNAUTHORIZED=false
```

## Solution 5: Check Network Connectivity

```bash
# Test if port is reachable
nc -zv a368124-akamai-prod-3023287-default.g2a.akamaidb.net 20678

# Expected output:
# Connection to ... 20678 port [tcp/*] succeeded!
```

**If this fails:**

- Check firewall rules on Ubuntu server
- Verify database firewall allows your IP
- Check if your hosting provider blocks outbound connections

## Solution 6: Increase Connection Timeout

Edit `.env`:

```bash
# Increase timeout to 60 seconds (default is 10s)
DB_CONNECT_TIMEOUT=60000

# Increase idle timeout
DB_IDLE_TIMEOUT=30000
```

## Complete `.env` Configuration for Linode

```bash
# Login Credentials
APP_USERNAME=datascraper
APP_PASSWORD=superdata

# API Configuration
API_KEY=ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j

# URLs
LOGIN_URL=https://pd888.nigaxo.com/login
REPORTS_URL=https://pd888.nigaxo.com/report/summary-new
API_BASE_URL=https://pd888.vobaka.com/api/report

# Backblaze B2 Configuration
B2_UPLOAD_ENABLED=true
B2_APPLICATION_KEY_ID=0042f8f3a4dd3fe0000000002
B2_APPLICATION_KEY=K0046+fG4HUtLuo3uuHpDvPzWXh2Bb4
B2_BUCKET_ID=e23fd80f537ac42d9d930f1e
B2_BUCKET_NAME=pldhistoricaldata
B2_FOLDER_PREFIX=paldo888-scraper/

# Akamai/Linode Managed PostgreSQL Database
DB_HOST=a368124-akamai-prod-3023287-default.g2a.akamaidb.net
DB_PORT=20678
DB_NAME=defaultdb
DB_USER=akmadmin
DB_PASSWORD=REDACTED

# SSL Configuration (REQUIRED for managed databases)
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false

# Connection Settings
DB_CONNECT_TIMEOUT=60000
DB_IDLE_TIMEOUT=30000
DB_POOL_MAX=10
```

## Testing After Configuration

### Test 1: Node.js Connection Test

```bash
cd /root/pd88-scraper
node -e "require('dotenv').config(); const {testConnection} = require('./src/config/database'); testConnection().then(r => { console.log('Result:', r); process.exit(r ? 0 : 1); });"
```

**Expected output:**

```
[2025-10-11 07:58:30.784] New database client connected to pool
[2025-10-11 07:58:30.800] Database connection successful. Server time: ...
Result: true
```

### Test 2: Run Migrations

```bash
node run-migrations.js
```

**Expected output:**

```
🗄️  PostgreSQL Database Migration Runner
🔍 Testing database connection...
Database connection successful. Server time: ...
✅ Successful: 11
❌ Failed: 0
🎉 All migrations completed successfully!
```

## Common Error Messages

### "ECONNREFUSED"

```
Error: connect ECONNREFUSED
```

**Cause:** Database server not reachable
**Solution:** Check DB_HOST and DB_PORT, verify firewall settings

### "password authentication failed"

```
Error: password authentication failed for user "akmadmin"
```

**Cause:** Wrong credentials
**Solution:** Double-check DB_USER and DB_PASSWORD in .env file

### "database does not exist"

```
Error: database "defaultdb" does not exist
```

**Cause:** Wrong database name
**Solution:** Verify DB_NAME matches Linode database name

### "SSL connection required"

```
Error: connection requires a valid client certificate
```

**Cause:** Database requires SSL but not configured
**Solution:** Set `DB_SSL=true` in .env file

### "certificate verify failed"

```
Error: self signed certificate in certificate chain
```

**Cause:** Database uses self-signed certificate
**Solution:** Set `DB_SSL_REJECT_UNAUTHORIZED=false` in .env file

## Quick Fix Command

Create the correct `.env` file on your server:

```bash
cd /root/pd88-scraper

cat > .env << 'EOF'
# Login Credentials
APP_USERNAME=datascraper
APP_PASSWORD=superdata

# API Configuration
API_KEY=ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j

# URLs
LOGIN_URL=https://pd888.nigaxo.com/login
REPORTS_URL=https://pd888.nigaxo.com/report/summary-new
API_BASE_URL=https://pd888.vobaka.com/api/report

# Backblaze B2
B2_UPLOAD_ENABLED=true
B2_APPLICATION_KEY_ID=0042f8f3a4dd3fe0000000002
B2_APPLICATION_KEY=K0046+fG4HUtLuo3uuHpDvPzWXh2Bb4
B2_BUCKET_ID=e23fd80f537ac42d9d930f1e
B2_BUCKET_NAME=pldhistoricaldata
B2_FOLDER_PREFIX=paldo888-scraper/

# Linode Database
DB_HOST=a368124-akamai-prod-3023287-default.g2a.akamaidb.net
DB_PORT=20678
DB_NAME=defaultdb
DB_USER=akmadmin
DB_PASSWORD=REDACTED
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false
DB_CONNECT_TIMEOUT=60000
EOF

# Verify file was created
cat .env | grep DB_

# Test connection
node -e "require('dotenv').config(); const {testConnection} = require('./src/config/database'); testConnection().then(r => process.exit(r ? 0 : 1));"

# If connection succeeds, run migrations
node run-migrations.js
```

## Still Having Issues?

### Enable Debug Logging

Add to your `.env`:

```bash
NODE_DEBUG=net,tls
```

Then run:

```bash
NODE_DEBUG=net,tls node run-migrations.js 2>&1 | tee debug.log
```

This will show detailed connection information.

### Check Linode Database Status

1. Log into Linode Cloud Manager
2. Check database status (should be "Active")
3. Check recent connection logs
4. Verify maintenance isn't scheduled

### Contact Support Checklist

If you need to contact Linode support, provide:

- Your server's public IP address
- Database cluster ID
- Error message from `node run-migrations.js`
- Output from `psql` connection test
- Confirmation that IP is whitelisted in database firewall
