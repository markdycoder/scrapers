# Environment-Specific Database Configuration

This guide explains how to set up separate database configurations for development and production environments.

## Overview

The scraper supports environment-specific configurations to:

- Use local database for development/testing
- Use remote/managed database for production
- Different connection settings per environment
- Easy switching between environments

## Setup

### 1. Development Environment

**Create development database:**

```bash
# Connect to PostgreSQL
psql -U postgres

# Create development database
CREATE DATABASE yume_scraper_dev;

# Apply schema
\c yume_scraper_dev
\i schema.sql
```

**Configure `.env.development`:**

```env
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_NAME=yume_scraper_dev
DB_USER=postgres
DB_PASSWORD=your_dev_password
DB_SSL=false
DB_MAX_CONNECTIONS=5
```

**Use development configuration:**

```bash
# Copy development config
cp .env.development .env

# Or use directly
npm run start:dev
```

### 2. Production Environment

**Create production database:**

Option A - Local production database:

```bash
psql -U postgres
CREATE DATABASE yume_scraper_prod;
\c yume_scraper_prod
\i schema.sql
```

Option B - Managed database (AWS RDS, DigitalOcean, etc.):

```bash
# Connect to remote database
psql -h your-db-host.example.com -U admin -d postgres

# Create database
CREATE DATABASE yume_scraper_prod;

# Create application user with limited permissions
CREATE USER yume_app_user WITH PASSWORD 'secure_password';
GRANT ALL PRIVILEGES ON DATABASE yume_scraper_prod TO yume_app_user;

# Connect and apply schema
\c yume_scraper_prod
\i schema.sql

# Grant table permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO yume_app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO yume_app_user;
```

**Configure `.env.production`:**

```env
NODE_ENV=production

DB_HOST=your-production-db.example.com
DB_PORT=5432
DB_NAME=yume_scraper_prod
DB_USER=yume_app_user
DB_PASSWORD=your_secure_production_password
DB_SSL=true
DB_MAX_CONNECTIONS=20

# Optional: For managed databases with SSL
# DB_SSL_CA_PATH=/path/to/ca-certificate.crt
```

**Use production configuration:**

```bash
# Copy production config
cp .env.production .env

# Or use directly
npm run start:prod

# With PM2
npm run pm2:start:prod
```

## Environment Variables

### Core Settings

| Variable      | Description       | Dev Example        | Prod Example        |
| ------------- | ----------------- | ------------------ | ------------------- |
| `NODE_ENV`    | Environment name  | `development`      | `production`        |
| `DB_HOST`     | Database host     | `localhost`        | `db.example.com`    |
| `DB_PORT`     | Database port     | `5432`             | `5432`              |
| `DB_NAME`     | Database name     | `yume_scraper_dev` | `yume_scraper_prod` |
| `DB_USER`     | Database user     | `postgres`         | `yume_app_user`     |
| `DB_PASSWORD` | Database password | `dev_pass`         | `secure_prod_pass`  |

### Optional Settings

| Variable             | Description          | Default | When to Use           |
| -------------------- | -------------------- | ------- | --------------------- |
| `DB_SSL`             | Enable SSL           | `false` | `true` for production |
| `DB_MAX_CONNECTIONS` | Pool size            | `10`    | Higher for production |
| `DB_SSL_CA_PATH`     | SSL certificate path | -       | Managed databases     |

## Switching Environments

### Method 1: Using Environment Files

```bash
# Switch to development
cp .env.development .env
npm start

# Switch to production
cp .env.production .env
npm start
```

### Method 2: Using NPM Scripts

```bash
# Development
npm run start:dev

# Production
npm run start:prod
```

### Method 3: Using PM2

```bash
# Start in development mode
pm2 start ecosystem.config.cjs

# Start in production mode
pm2 start ecosystem.config.cjs --env production

# Or use npm scripts
npm run pm2:start          # Development
npm run pm2:start:prod     # Production
```

### Method 4: Direct Environment Variable

```bash
# Linux/Mac
NODE_ENV=production node scraper.js

# Windows PowerShell
$env:NODE_ENV="production"; node scraper.js
```

## Database Naming Convention

Recommended naming pattern:

- Development: `{app_name}_dev` (e.g., `yume_scraper_dev`)
- Staging: `{app_name}_staging` (e.g., `yume_scraper_staging`)
- Production: `{app_name}_prod` or `{app_name}` (e.g., `yume_scraper_prod`)

## SSL Configuration

### When to Use SSL

- ✅ Production databases (always)
- ✅ Remote databases
- ✅ Managed database services (AWS RDS, DigitalOcean, Azure, etc.)
- ❌ Local development databases

### Basic SSL (No Certificate)

```env
DB_SSL=true
```

### SSL with CA Certificate

```env
DB_SSL=true
DB_SSL_CA_PATH=/path/to/ca-certificate.crt
```

**Download certificates:**

**AWS RDS:**

```bash
curl -o rds-ca-2019.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
```

**DigitalOcean:**

```bash
# Download from DO control panel
# Or use provided certificate URL
```

## Connection Pooling

Adjust based on environment needs:

**Development:**

```env
DB_MAX_CONNECTIONS=5
```

- Lower connections for local testing
- Reduces resource usage

**Production:**

```env
DB_MAX_CONNECTIONS=20
```

- Higher connections for concurrent requests
- Better performance under load

## Best Practices

### 1. Never Commit Real Credentials

```bash
# Add to .gitignore
.env
.env.development
.env.production
.env.local
```

### 2. Use Separate Databases

- ✅ Development: `yume_scraper_dev`
- ✅ Production: `yume_scraper_prod`
- ❌ Don't use same database for both

### 3. Limit Production User Permissions

```sql
-- Don't use superuser in production
CREATE USER yume_app_user WITH PASSWORD 'secure_pass';
GRANT CONNECT ON DATABASE yume_scraper_prod TO yume_app_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO yume_app_user;
```

### 4. Enable SSL in Production

Always use SSL/TLS for remote database connections.

### 5. Regular Backups

**Development:**

```bash
# Backup when needed
pg_dump -U postgres yume_scraper_dev > backup_dev.sql
```

**Production:**

```bash
# Automated daily backups
0 2 * * * pg_dump -U yume_app_user -h db.example.com yume_scraper_prod > /backups/yume_$(date +\%Y\%m\%d).sql
```

## Verification

### Check Current Configuration

```bash
# View loaded environment
node -e "require('dotenv').config(); console.log('ENV:', process.env.NODE_ENV); console.log('DB:', process.env.DB_NAME)"

# Or add to scraper
console.log('Environment:', process.env.NODE_ENV);
console.log('Database:', process.env.DB_NAME);
```

### Test Database Connection

```bash
# Development
psql -h localhost -U postgres -d yume_scraper_dev -c "SELECT 'Connected to development database';"

# Production
psql -h your-db-host.example.com -U yume_app_user -d yume_scraper_prod -c "SELECT 'Connected to production database';"
```

### Check PM2 Environment

```bash
pm2 show yume-scraper-scheduler

# Look for env section showing NODE_ENV
```

## Troubleshooting

### Wrong Database Being Used

Check which `.env` file is active:

```bash
cat .env | grep DB_NAME
```

### SSL Connection Fails

```bash
# Test SSL connection
psql "postgresql://user:pass@host:5432/dbname?sslmode=require"
```

### Connection Pool Exhausted

Increase `DB_MAX_CONNECTIONS` in production:

```env
DB_MAX_CONNECTIONS=30
```

### Permission Denied

Grant proper permissions:

```sql
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO yume_app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO yume_app_user;
```

## Migration Between Environments

### Copy Data from Dev to Prod

```bash
# 1. Dump development data
pg_dump -U postgres -d yume_scraper_dev -a > data_dev.sql

# 2. Restore to production
psql -h prod-host -U yume_app_user -d yume_scraper_prod -f data_dev.sql
```

### Clone Production to Development

```bash
# 1. Backup production
pg_dump -h prod-host -U yume_app_user yume_scraper_prod > prod_backup.sql

# 2. Drop and recreate dev database
psql -U postgres -c "DROP DATABASE IF EXISTS yume_scraper_dev;"
psql -U postgres -c "CREATE DATABASE yume_scraper_dev;"

# 3. Restore to development
psql -U postgres -d yume_scraper_dev -f prod_backup.sql
```

## Additional Resources

- [DATABASE_GUIDE.md](DATABASE_GUIDE.md) - General database guide
- [DATABASE_QUICKSTART.md](DATABASE_QUICKSTART.md) - Quick setup guide
- [PM2_DEPLOYMENT.md](PM2_DEPLOYMENT.md) - PM2 deployment guide
