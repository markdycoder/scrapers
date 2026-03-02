# Production Deployment Guide

Deploy the GRS Backend API to a Linode Ubuntu server with a custom Namecheap domain and HTTPS.

---

## Prerequisites

- Linode account with a freshly provisioned **Ubuntu 22.04 LTS** server (any size; Nanode 1GB is fine to start)
- Root SSH access to the server
- A domain registered on Namecheap (e.g. `yourdomain.com`)
- Your Linode's public IPv4 address (visible on the Linode dashboard)

---

## Part 1 — Point Namecheap DNS at Your Linode

1. Log in to **Namecheap → Domain List → Manage** your domain.
2. Go to **Advanced DNS** tab.
3. Delete any existing `A Record` for `@` and add:

| Type     | Host  | Value            | TTL  |
| -------- | ----- | ---------------- | ---- |
| A Record | `@`   | `YOUR_LINODE_IP` | Auto |
| A Record | `www` | `YOUR_LINODE_IP` | Auto |

4. Save. DNS propagation takes a few minutes to a few hours.  
   Test from PowerShell when ready:
   ```powershell
   Resolve-DnsName yourdomain.com
   ```

---

## Part 2 — Initial Server Setup

SSH in as root:

```bash
ssh root@YOUR_LINODE_IP
```

### 2.1 Update the system

```bash
apt update && apt upgrade -y
```

### 2.2 Create a non-root deploy user

```bash
adduser deploy                      # set a strong password when prompted
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
```

### 2.3 Configure the firewall

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'              # ports 80 + 443
ufw enable
```

### 2.4 Verify and re-login as deploy

```bash
ssh deploy@YOUR_LINODE_IP
```

---

## Part 3 — Install Dependencies

```bash
sudo apt update

# Python 3.11+
sudo apt install -y python3.11 python3.11-venv python3-pip

# Nginx
sudo apt install -y nginx

# Certbot (Let's Encrypt SSL)
sudo apt install -y certbot python3-certbot-nginx

# Git
sudo apt install -y git

# PostgreSQL (skip if DB is on a separate server)
sudo apt install -y postgresql postgresql-contrib
```

---

## Part 4 — PostgreSQL Setup

> Skip this section if you are connecting to an existing remote PostgreSQL instance. Just update `.env` with the remote host/credentials.

```bash
sudo -u postgres psql
```

Inside psql:

```sql
CREATE USER grs_user WITH PASSWORD 'a_strong_password_here';
CREATE DATABASE grs_scraper_dev OWNER grs_user;
GRANT ALL PRIVILEGES ON DATABASE grs_scraper_dev TO grs_user;
\q
```

The Node.js scraper (`yume-scraper`) must be configured to write to this same database. Make sure both services share the same `GRS_DB_*` credentials.

---

## Part 5 — Deploy the Application

### 5.1 Clone the repository

```bash
cd /home/deploy
git clone https://github.com/YOUR_ORG/grs-backend-api.git
cd grs-backend-api
```

### 5.2 Create the Python virtual environment

```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 5.3 Create the `.env` file

```bash
nano .env
```

Paste and edit:

```env
GRS_DB_HOST=localhost
GRS_DB_PORT=5432
GRS_DB_NAME=grs_scraper_dev
GRS_DB_USER=grs_user
GRS_DB_PASSWORD=a_strong_password_here
GRS_DB_SSL=false
APP_HOST=127.0.0.1
APP_PORT=8000
```

> `APP_HOST=127.0.0.1` — Uvicorn only listens on localhost; Nginx handles the public interface.

```bash
chmod 600 .env        # restrict access to owner only
```

### 5.4 Smoke-test the app

```bash
source .venv/bin/activate
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
# Should print "Uvicorn running on http://127.0.0.1:8000"
# Ctrl+C to stop
```

---

## Part 6 — Systemd Service (auto-start + crash recovery)

```bash
sudo nano /etc/systemd/system/grs-api.service
```

Paste:

```ini
[Unit]
Description=GRS Member Report API
After=network.target postgresql.service

[Service]
User=deploy
Group=deploy
WorkingDirectory=/home/deploy/grs-backend-api
EnvironmentFile=/home/deploy/grs-backend-api/.env
ExecStart=/home/deploy/grs-backend-api/.venv/bin/python -m uvicorn app.main:app \
    --host 127.0.0.1 \
    --port 8000 \
    --workers 2 \
    --proxy-headers \
    --forwarded-allow-ips="*"
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable grs-api
sudo systemctl start grs-api
sudo systemctl status grs-api     # should show "active (running)"
```

View live logs at any time:

```bash
sudo journalctl -u grs-api -f
```

---

## Part 7 — Nginx Reverse Proxy

### 7.1 Create site config

```bash
sudo nano /etc/nginx/sites-available/grs-api
```

Paste (replace `yourdomain.com`):

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    # Proxy all traffic to Uvicorn
    location / {
        proxy_pass         http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

### 7.2 Enable the site

```bash
sudo ln -s /etc/nginx/sites-available/grs-api /etc/nginx/sites-enabled/
sudo nginx -t                      # must print "syntax is ok" and "test is successful"
sudo systemctl reload nginx
```

Test HTTP (before SSL):

```bash
curl http://yourdomain.com/api/grs/member-report/snapshots
```

---

## Part 8 — HTTPS with Let's Encrypt (Certbot)

> DNS must have propagated before this step or Certbot will fail.

```bash
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Follow the prompts:

- Provide an email address for renewal notices
- Agree to terms of service
- Choose whether to receive EFF emails
- Select **redirect** (option 2) to force HTTPS

Certbot automatically edits your Nginx config and adds the SSL block. Verify:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

Test HTTPS:

```bash
curl https://yourdomain.com/api/grs/member-report/snapshots
# Dashboard:
curl -I https://yourdomain.com/dashboard
```

### 8.1 Verify auto-renewal

Certbot installs a systemd timer. Confirm it is active:

```bash
sudo systemctl status certbot.timer
```

To manually test renewal:

```bash
sudo certbot renew --dry-run
```

---

## Part 9 — Deploying Updates

When you push new code to the repo, pull and restart on the server:

```bash
cd /home/deploy/grs-backend-api
git pull
source .venv/bin/activate
pip install -r requirements.txt    # only needed if requirements changed
sudo systemctl restart grs-api
sudo systemctl status grs-api
```

---

## Part 10 — (Optional) Deploy from GitHub Actions

Create `.github/workflows/deploy.yml` in the repo to auto-deploy on push to `main`:

```yaml
name: Deploy to production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: SSH deploy
        uses: appleboy/ssh-action@v1.0.3
        with:
          host: ${{ secrets.PROD_HOST }}
          username: deploy
          key: ${{ secrets.PROD_SSH_KEY }}
          script: |
            cd /home/deploy/grs-backend-api
            git pull
            source .venv/bin/activate
            pip install -r requirements.txt --quiet
            sudo systemctl restart grs-api
```

Add these secrets in **GitHub → repo → Settings → Secrets and variables → Actions**:

- `PROD_HOST` — your Linode IP or domain
- `PROD_SSH_KEY` — contents of `~/.ssh/id_rsa` (private key for the `deploy` user)

---

## Quick Reference

| URL                                                      | What it serves                     |
| -------------------------------------------------------- | ---------------------------------- |
| `https://yourdomain.com/dashboard`                       | Dashboard SPA                      |
| `https://yourdomain.com/docs`                            | FastAPI interactive docs (Swagger) |
| `https://yourdomain.com/api/grs/member-report/snapshots` | Snapshot list                      |
| `https://yourdomain.com/api/grs/daily-report/summary`    | Daily summary                      |

| Command                          | Purpose                   |
| -------------------------------- | ------------------------- |
| `sudo systemctl restart grs-api` | Restart after code change |
| `sudo journalctl -u grs-api -f`  | Live logs                 |
| `sudo nginx -t`                  | Validate Nginx config     |
| `sudo certbot renew --dry-run`   | Test SSL renewal          |

---

## Troubleshooting

**502 Bad Gateway** — Uvicorn isn't running. Check:

```bash
sudo systemctl status grs-api
sudo journalctl -u grs-api --since "5 min ago"
```

**503 from the API** — No complete snapshot in the DB yet. The Node.js scraper hasn't run or failed. Check scraper logs.

**Certbot fails with "Could not resolve host"** — DNS has not propagated yet. Wait and retry.

**DB connection refused** — Confirm PostgreSQL is running and `.env` credentials match:

```bash
sudo systemctl status postgresql
psql -h localhost -U grs_user -d grs_scraper_dev
```
