# Secure Centralized Portal & Credential Management System

A production-grade, security-first centralized portal and credential management application built with Node.js, Express, and plain HTML5, CSS3, and vanilla JavaScript.

---

## 1. System Overview

Modern organizations operate dozens of specialized internal and external web portals (HR, ERP, CRM, Cloud Infrastructure, IT Helpdesk, Monitoring, etc.). Employees struggle with portal sprawl and credentials management.

This system provides:
- **Centralized Workspaces**: Single sign-on gateway displaying only authorized, active portals assigned by administrators.
- **Client-Side Credential Vault**: Encrypted storage for external portal logins using **AES-256-GCM** with per-record random IVs, authentication tags, and key versioning.
- **Strict Role-Based Access Control**: Live server-side authorization on every endpoint. Hiding controls on the client is never trusted.
- **Two-Factor Authentication (MFA)**: RFC 6238 TOTP authenticator app enrollment with Argon2id-hashed single-use recovery codes.
- **Audit Logging**: Keyed HMAC-SHA256 chained audit logs for tamper detection.

---

## 2. Security Architecture

| Security Domain | Implementation | Standard / Algorithm |
| :--- | :--- | :--- |
| **Account Passwords** | Argon2id with OWASP parameters (64MB memory, 3 iterations, 4 threads) | `argon2.argon2id` |
| **Credential Encryption** | AES-256-GCM with 96-bit random IV and 128-bit authentication tag | `crypto.createCipheriv('aes-256-gcm')` |
| **Session Security** | Server-side JSON sessions with 256-bit cryptographic IDs | `HttpOnly`, `SameSite=Strict`, `Secure` |
| **CSRF Protection** | Per-session cryptographic token validation on all state-changing requests | `X-CSRF-Token` header |
| **File Uploads** | Strict mime filtering, Sharp image re-encoding to PNG (strips EXIF & malware) | `multer` + `sharp` |
| **Rate Limiting** | Tiered rate limiting (Auth, Vault, Global API) + account lockout | `express-rate-limit` |
| **Audit Logs** | Keyed HMAC-SHA256 chained hash integrity | `crypto.createHmac('sha256')` |

---

## 3. Project Structure

```text
centralized-portal/
├── index.html                  # Main SPA interface (Login, Dashboard, Admin Panel)
├── style.css                   # Modern white enterprise design system
├── script.js                   # Client controller with CSRF & vault safeguards
├── server.js                   # Express backend API, auth, AES-256-GCM vault & storage
├── package.json                # Dependencies and automated scripts
├── .env.example                # Template for environment configuration
├── .gitignore                  # Protection against secret and data leaks
├── README.md                   # System documentation & deployment guide
├── test/
│   └── security.test.js        # Automated test suite (20 security scenarios)
├── data/
│   ├── users.json              # Internal user accounts (Argon2id hashes)
│   ├── portals.json            # 20+ organization portal cards
│   ├── permissions.json        # Per-user portal authorization matrix
│   ├── credentials.json        # Encrypted external credentials (AES-256-GCM)
│   ├── security-events.jsonl   # Structured HMAC-chained audit log
│   └── sessions/               # Server-side active session store
└── uploads/
    └── portal-icons/           # Sanitized, re-encoded portal icons
```

---

## 4. Quick Start & Installation

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment
Copy `.env.example` to `.env`. Real 256-bit random keys can be generated using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`:

```ini
PORT=8002
HOST=127.0.0.1
LAN_IP=192.168.1.91
NODE_ENV=development
SESSION_SECRET=your_64_character_hex_session_secret
SESSION_IDLE_TIMEOUT_MINUTES=20
SESSION_ABSOLUTE_TIMEOUT_HOURS=8
COOKIE_SECURE=false

PORTAL_ACTIVE_KEY_VERSION=v1
PORTAL_ENCRYPTION_KEY_V1=your_64_character_hex_aes_256_key
AUDIT_HMAC_KEY=your_64_character_hex_hmac_audit_key
```

IIS ARR (production-style): public frontend **8064 → 8063**, public backend **8001 → Node 8002**. Run once as Admin:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup_iis_arr.ps1
```

### Step 3: Initialize the First Administrator
The system does not ship with insecure default credentials. Run the CLI initialization command:
```bash
npm run init-admin
```
*Creates initial administrator with username `admin` and assigns all default enterprise portals.*

### Step 4: Start Application
```bash
npm start
```
Node listens on **127.0.0.1:8002**. Open **http://192.168.1.91:8064** (IIS ARR frontend) or call API via **http://192.168.1.91:8001**.

---

## 5. Automated Security Test Suite

The project includes an automated test suite verifying all 20 security scenarios:

```bash
npm test
```

### Verified Test Scenarios:
1. Unauthenticated API requests are rejected with HTTP 401.
2. Ordinary users cannot access administrator endpoints (HTTP 403).
3. Users cannot access portals not explicitly assigned to them.
4. Guessing another user's portal ID cannot expose their credentials.
5. Guessing credential record IDs cannot bypass ownership checks.
6. Revoked permissions and deactivated accounts take effect immediately.
7. Internal account passwords are stored as Argon2id hashes, never in plaintext.
8. External portal passwords are encrypted at rest with AES-256-GCM.
9. Changing ciphertext or auth tag causes decryption to fail safely.
10. Session identifiers are regenerated after authentication.
11. Login and MFA rate limits prevent brute-force attacks.
12. Invalid or missing CSRF tokens are rejected with HTTP 403.
13. XSS payloads in portal/user fields are sanitized and treated as harmless text.
14. Disguised non-image uploads are rejected by Sharp validation.
15. Direct HTTP requests to `/data`, `/.env`, and `/uploads` are blocked.
16. Administrator actions create structured entries in `security-events.jsonl`.
17. No audit log contains raw passwords, recovery codes, keys, or tokens.
18. Concurrent writes do not corrupt files (mutex lock).
19. Restarting the server preserves all application data.
20. Backup restoration and key rotation re-encrypt records without data loss.

---

## 6. Key Rotation & Backup Operations

### Credential Vault Key Rotation
To rotate external credential encryption keys (e.g., from `v1` to `v2`):
1. Add `PORTAL_ENCRYPTION_KEY_V2` to `.env`.
2. Set `PORTAL_ACTIVE_KEY_VERSION=v2`.
3. Run the rotation utility:
```bash
npm run rotate-keys
```
*Automatically creates a safety backup, decrypts records using `v1`, and re-encrypts using `v2`.*

### Data Backup & Restore
- **Backup**:
  ```bash
  powershell -Command "Copy-Item -Path 'data' -Destination 'backups/data_$(Get-Date -Format 'yyyyMMdd_HHmmss')' -Recurse"
  ```
- **Restore**:
  Stop the server, replace the `data/` folder from the backup archive, and restart.

---

## 7. Production Deployment Recommendations

For high-concurrency or multi-instance deployments:
1. **Secrets Management**: Store `SESSION_SECRET`, `PORTAL_ENCRYPTION_KEY_V1`, and `AUDIT_HMAC_KEY` in AWS Secrets Manager, HashiCorp Vault, or Azure Key Vault.
2. **Database Migration**: Migrate `data/*.json` to PostgreSQL with row-level security.
3. **Session Store**: Use Redis for distributed session storage.
4. **HTTPS / Reverse Proxy**: Place behind Nginx or Cloudflare with `COOKIE_SECURE=true` and HTTP Strict Transport Security (HSTS).
