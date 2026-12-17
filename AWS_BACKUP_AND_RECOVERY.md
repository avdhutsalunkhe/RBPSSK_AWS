# AWS Billing, S3 Backups, EBS Snapshots & Rollback Guide

Complete guide for protecting **RBPSSK Portal (`https://rbpssk.in`)** on AWS EC2 (Amazon Linux 2023).

---

## 1. Set Up an AWS Billing Alert (Prevent Surprise Bills)
1. Sign in to **AWS Console** → search **Billing and Cost Management** → click **Budgets** (left sidebar).
2. Click **Create a budget** → choose **Zero spend budget** (or **Monthly cost budget** and set `$1.00` or `$5.00`).
3. Enter your email address under **Email recipients** → click **Create budget**.

*(You will receive an email alert immediately if your account crosses Free Tier limits.)*

---

## 2. Daily 5:00 PM MongoDB Backup to Amazon S3

### A. Create a Private S3 Bucket
1. Open **AWS Console → S3** → click **Create bucket**.
2. Enter a unique **Bucket name** (for example: `rbpssk-portal-backups-2026`).
3. Keep **Block all public access** enabled → click **Create bucket**.

### B. Attach an IAM Role to EC2 (No Access Keys Needed)
1. Open **AWS Console → IAM → Roles → Create role**.
2. Choose **AWS service** → **EC2** → **Next**.
3. Attach **`AmazonS3FullAccess`** (or a policy scoped to your backup bucket) → name it `ec2-s3-backup-role` → **Create role**.
4. Open **EC2 → Instances** → select your instance → **Actions → Security → Modify IAM role** → select `ec2-s3-backup-role` → **Update IAM role**.

### C. Schedule Daily 5:00 PM IST Backup on AWS Linux
Run on your EC2 terminal (replace `rbpssk-portal-backups-2026` with your bucket name):
```bash
sudo timedatectl set-timezone Asia/Kolkata
sudo dnf install -y cronie mongodb-database-tools
sudo systemctl enable --now crond

mkdir -p /home/ec2-user/backups
echo '0 17 * * * /usr/bin/mongodump --db rbpssk_portal_db --out /home/ec2-user/backups/latest_tmp && rm -rf /home/ec2-user/backups/latest && mv /home/ec2-user/backups/latest_tmp /home/ec2-user/backups/latest && /usr/bin/aws s3 sync /home/ec2-user/backups/latest s3://rbpssk-portal-backups-2026/latest --delete' | crontab -
```

Verify the schedule and test S3 access:
```bash
crontab -l
aws s3 ls s3://rbpssk-portal-backups-2026/
```

---

## 3. How to Roll Back / Restore MongoDB from S3 (or Local Backup)

### Option A: Restore from Local EC2 Backup (`/home/ec2-user/backups/latest`)
```bash
mongorestore --drop --db rbpssk_portal_db /home/ec2-user/backups/latest/rbpssk_portal_db
pm2 restart rbpssk-portal
```

### Option B: Restore from Amazon S3 (Works Even on a Brand-New EC2 Server)
```bash
mkdir -p /home/ec2-user/backups/restore
aws s3 sync s3://rbpssk-portal-backups-2026/latest /home/ec2-user/backups/restore
mongorestore --drop --db rbpssk_portal_db /home/ec2-user/backups/restore/rbpssk_portal_db
pm2 restart rbpssk-portal
```

---

## 4. EBS Snapshot (Full Server Backup & Rollback)

An **EBS Snapshot** backs up your **entire EC2 server** (OS, Node.js, Nginx, SSL certificates, code, `.env`, uploads, and MongoDB).

### What Is an EBS Snapshot Used For?
- **Safety net before risky changes**: Take a snapshot before upgrading Node.js, Nginx, MongoDB, or editing system files—if anything breaks, you can roll back the whole server in minutes.
- **Disaster recovery**: If someone accidentally deletes files, `.env`, SSL certificates, or breaks Linux configuration, you can restore the server to its exact working state.
- **Cloning / migrating to a bigger server**: Create an AMI from your snapshot and launch a larger EC2 instance (e.g., moving from `t3.micro` to `t3.small`) without reinstalling anything.
- **Difference between backups**:
  - **Git Rollback**: Undoes only application code changes.
  - **S3 MongoDB Backup**: Restores only database records (`rbpssk_portal_db`).
  - **EBS Snapshot**: Restores the **entire server** (OS + configs + code + uploads + database) as a point-in-time copy.

### A. Create an EBS Snapshot
1. Open **AWS Console → EC2 → Instances** → click your instance → **Storage** tab.
2. Click your **Volume ID** (`vol-...`).
3. Click **Actions → Create snapshot**.
4. Enter description (e.g. `rbpssk-working-server-2026-12-17`) → click **Create snapshot**.

### B. How to Roll Back / Restore Using an EBS Snapshot

#### Method 1: Replace the Root Volume on Your Existing Instance (Same IP)
1. In **EC2 → Instances**, **Stop** your EC2 instance.
2. Go to **EC2 → Elastic Block Store → Snapshots**, select your snapshot → **Actions → Create image from snapshot** (or **Create volume from snapshot** in the same Availability Zone as your instance).
3. If using **Replace root volume** (fastest):
   - Go to **EC2 → Instances** → select your stopped/running instance → **Actions → Storage → Replace root volume**.
   - Choose **Select snapshot** → pick your snapshot → click **Create replacement task**.
   - Start/verify the instance—your server returns to the exact state when the snapshot was taken!

#### Method 2: Launch a New EC2 Instance from the Snapshot
1. Go to **EC2 → Snapshots** → select your snapshot → **Actions → Create image from snapshot** (creates an AMI).
2. Go to **EC2 → AMIs** → select the AMI → **Launch instance from AMI**.
3. Pick your instance type, key pair, and Security Group (ports `22`, `80`, `443`), then launch.
4. *(If using a domain like `rbpssk.in`, update your Elastic IP or GoDaddy `A` record to the new instance.)*

---

## 5. How to Roll Back Application Code (Git)
- **Temporarily test an older commit on EC2:**
  ```bash
  cd ~/rbpssk-portal
  git log -n 5 --oneline
  git checkout <COMMIT_HASH>
  pm2 restart rbpssk-portal
  ```
  *(To return to latest: `git checkout main && git pull origin main && pm2 restart rbpssk-portal`.)*

- **Permanently undo the latest commit on GitHub + EC2:**
  ```bash
  cd ~/rbpssk-portal
  git revert HEAD --no-edit
  git push origin main
  pm2 restart rbpssk-portal
  ```
