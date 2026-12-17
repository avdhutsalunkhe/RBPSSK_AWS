# RBPSSK Portal — Complete Beginner's Guide to AWS Deployment

This folder (`AWS/`) is a **clean, cloud-ready package** of the RBPSSK Portal:
- **No Windows IIS / `web.config` / `iisnode`**
- **No PM2 required** — runs natively via Linux `systemd` (`rbpssk-portal.service`)
- **Configurable Frontend & Backend URLs** via `.env` (`FRONTEND_URL`, `BACKEND_URL`, `ALLOWED_ORIGINS`)

---

## Step 1: Create an IAM User in AWS (Do NOT use the Root Account)

1. Log in to the **AWS Management Console** with your root email.
2. In the top search bar, search for **IAM** and open it.
3. In the left menu, click **Users** → **Create user**.
4. **User name:** `rbpssk-deployer` → click **Next**.
5. Select **Attach policies directly**, and attach:
   - `AmazonEC2FullAccess` (to create & manage your EC2 server)
   - `AmazonVPCReadOnlyAccess` (to view network/security groups)
   - *(Optional, only if using S3/CloudFront for separate frontend)*: `AmazonS3FullAccess`
6. Click **Next** → **Create user**.
7. Enable **Console access** & **MFA** (recommended):
   - Open the newly created `rbpssk-deployer` user → **Security credentials** tab.
   - Click **Enable console access** (set a strong password) and assign **MFA** (Google Authenticator).
   - *(Optional, if using AWS CLI from your PC)*: Under **Access keys**, click **Create access key** → **Command Line Interface (CLI)** → download the `.csv` file.
8. Sign out of the root account and sign in as your new **IAM user** (`rbpssk-deployer`) for all steps below.

---

## Step 2: Set Up MongoDB (Choose One)

### Option A: MongoDB Atlas (Easiest — Managed Cloud DB)
1. Go to [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free/paid cluster in the **Mumbai (`ap-south-1`)** region.
2. Create a database user (e.g., `rbpssk_admin` + strong password).
3. Under **Network Access**, allow your EC2 Public IP (or `0.0.0.0/0` temporarily during setup).
4. Copy the connection string:
   ```
   mongodb+srv://rbpssk_admin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/rbpssk_portal_db?retryWrites=true&w=majority
   ```

### Option B: Install MongoDB Directly on EC2
*(Included in Step 4 commands below if you prefer keeping the database on the same EC2 server.)*

---

## Step 3: Launch an AWS EC2 Server (Ubuntu 24.04 LTS)

1. In AWS Console (as your IAM user), select region **Asia Pacific (Mumbai) `ap-south-1`** in the top-right corner.
2. Search **EC2** → **Launch instance**:
   - **Name:** `rbpssk-portal-server`
   - **OS Image (AMI):** `Ubuntu Server 24.04 LTS (HVM)`
   - **Instance type:** `t3.small` (2 vCPU, 2 GB RAM — recommended) or `t3.micro` for light testing
   - **Key pair:** Click **Create new key pair** → name it `rbpssk-key` → format `.pem` → download and keep it safe!
   - **Network settings (Security Group):** Allow:
     - `SSH (22)` from **My IP** (your office/home IP)
     - `HTTP (80)` from **Anywhere (`0.0.0.0/0`)**
     - `HTTPS (443)` from **Anywhere (`0.0.0.0/0`)**
   - **Storage:** `20 GB gp3`
3. Click **Launch instance** and note your **Public IPv4 address** (e.g., `13.234.xx.xx`).

---

## Step 4: Upload Code & Install on EC2 (No PM2, No IIS)

Connect to your EC2 server from PowerShell on your Windows PC:
```powershell
ssh -i "C:\path\to\rbpssk-key.pem" ubuntu@YOUR_EC2_PUBLIC_IP
```

Once inside Ubuntu EC2, install **Node.js 22** and **Nginx**:
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx unzip

# Verify Node
node -v
```

*(If you chose Option B for local MongoDB on EC2, install MongoDB now; skip if using MongoDB Atlas.)*

Create the app directory and upload the contents of your `AWS/` folder:
```bash
sudo mkdir -p /var/www/rbpssk-portal
sudo chown -R ubuntu:ubuntu /var/www/rbpssk-portal
```
From your **Windows PowerShell** (in a new window):
```powershell
scp -i "C:\path\to\rbpssk-key.pem" -r "c:\Users\Administrator\Documents\RBPSSK_PORTAL_Testing\AWS\*" ubuntu@YOUR_EC2_PUBLIC_IP:/var/www/rbpssk-portal/
```

Back on **EC2 SSH**, install dependencies:
```bash
cd /var/www/rbpssk-portal
npm install --omit=dev
```

---

## Step 5: Configure `.env` (Frontend & Backend URLs)

Create `/var/www/rbpssk-portal/.env` from `.env.example`:
```bash
cp /var/www/rbpssk-portal/.env.example /var/www/rbpssk-portal/.env
nano /var/www/rbpssk-portal/.env
```

Generate fresh encryption/session keys right in the terminal:
```bash
node -e "const c=require('crypto'); console.log('SESSION_SECRET=' + c.randomBytes(32).toString('hex')); console.log('PORTAL_ENCRYPTION_KEY_V1=' + c.randomBytes(32).toString('hex')); console.log('AUDIT_HMAC_KEY=' + c.randomBytes(32).toString('hex'));"
```

Update these key values in `.env`:
- **If testing with EC2 Public IP (HTTP, before domain/SSL):**
  ```env
  PORT=3000
  HOST=0.0.0.0
  NODE_ENV=production
  FRONTEND_URL=http://YOUR_EC2_PUBLIC_IP
  BACKEND_URL=http://YOUR_EC2_PUBLIC_IP
  APP_URL=http://YOUR_EC2_PUBLIC_IP
  ALLOWED_ORIGINS=http://YOUR_EC2_PUBLIC_IP
  COOKIE_SECURE=false
  ```
- **When using your Domain + HTTPS (recommended for production):**
  ```env
  FRONTEND_URL=https://portal.yourdomain.com
  BACKEND_URL=https://portal.yourdomain.com
  APP_URL=https://portal.yourdomain.com
  ALLOWED_ORIGINS=https://portal.yourdomain.com
  COOKIE_SECURE=true
  ```
- Also set `MONGODB_URI`, `SMTP_USER`, and `SMTP_PASSWORD`.

Migrate seed JSON data into MongoDB (first-time setup):
```bash
cd /var/www/rbpssk-portal
node scripts/migrate_to_mongodb.js
```

---

## Step 6: Run with Linux `systemd` (Replaces PM2 & IIS)

Install the included `systemd` service so Ubuntu starts and auto-restarts Node.js automatically without PM2:
```bash
sudo cp /var/www/rbpssk-portal/rbpssk-portal.service /etc/systemd/system/rbpssk-portal.service
sudo systemctl daemon-reload
sudo systemctl enable rbpssk-portal
sudo systemctl start rbpssk-portal

# Check status & logs
sudo systemctl status rbpssk-portal
sudo journalctl -u rbpssk-portal -f
```

Useful service commands (no PM2 needed):
- **Restart after code/env change:** `sudo systemctl restart rbpssk-portal`
- **Stop:** `sudo systemctl stop rbpssk-portal`
- **View logs:** `sudo journalctl -u rbpssk-portal -n 100 --no-pager`

---

## Step 7: Configure Nginx Reverse Proxy + HTTPS SSL

Create `/etc/nginx/sites-available/rbpssk-portal`:
```bash
sudo tee /etc/nginx/sites-available/rbpssk-portal > /dev/null <<'EOF'
server {
    listen 80;
    server_name YOUR_DOMAIN_OR_EC2_IP;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/rbpssk-portal /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
```

### Enable Free HTTPS SSL (Once Domain Points to EC2 IP):
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d portal.yourdomain.com
```
After SSL succeeds, set `COOKIE_SECURE=true` and `https://...` in `/var/www/rbpssk-portal/.env`, then run:
```bash
sudo systemctl restart rbpssk-portal
```

---

## Optional: Split Frontend (S3/CloudFront) & Backend (Separate URLs)

If you ever host the React frontend on a **different domain** (e.g. `https://portal.yourdomain.com`) from the backend (`https://api.yourdomain.com`):
1. In `AWS/frontend/.env`, set:
   ```env
   VITE_API_BASE_URL=https://api.yourdomain.com
   ```
2. Rebuild frontend:
   ```bash
   cd AWS/frontend && npm install && npm run build
   ```
3. In backend `AWS/.env`, set:
   ```env
   FRONTEND_URL=https://portal.yourdomain.com
   BACKEND_URL=https://api.yourdomain.com
   ALLOWED_ORIGINS=https://portal.yourdomain.com
   COOKIE_SECURE=true
   ```
4. Restart backend: `sudo systemctl restart rbpssk-portal`.

---

## Health Check & Rollback
- **Health endpoint:** `GET http://YOUR_SERVER/api/health` → returns `{ "status": "ok", "db": "connected" }`.
- **Safe update:** Copy new files or `git pull`, run `sudo systemctl restart rbpssk-portal`. Keep a zip/backup of `/var/www/rbpssk-portal` before major updates so you can restore and restart in seconds.
