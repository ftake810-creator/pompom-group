# POM POM GROUP — Independent Video & Creator Platform

A responsive, bilingual (Bengali & English) video-sharing and creator platform built with **React**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **React Router**, and **Lucide React** — powered by an **independent Cloudflare Worker + Cloudflare D1** backend on the same origin (`/api/*`).

---

## Independent Architecture

- **Zero external auth dependencies**: No Firebase, no Google OAuth, no OTP, no CAPTCHA, no email verification, and no connection to any other website's Worker or database.
- **Same-origin hosting (`wrangler.jsonc`)**: Cloudflare Workers serves static frontend assets from `./dist` (`not_found_handling: "single-page-application"`) and routes `/api/*` first to `./worker/index.ts` (avoiding CORS and Cloudflare Error `100324`).
- **Database**: Dedicated **Cloudflare D1** database (`migrations/0001_initial_schema.sql`) with 11 tables:
  `users`, `sessions`, `creators`, `videos`, `subscriptions`, `advertisements`, `video_unlocks`, `comments`, `likes`, `saved_videos`, `watch_history`.
- **Password hashing**: Pure Web Crypto **PBKDF2-SHA256** (100,000 iterations, 16-byte random salt per user, constant-time verification).
- **Sessions**: Cryptographically random 32-byte opaque tokens sent via `HttpOnly; SameSite=Lax; Secure` (on HTTPS) cookies with **30-day persistence** across refreshes and browser reopens. Only SHA-256 token hashes are stored in D1.
- **Admin access control**: Controlled via Worker secrets (`ADMIN_EMAIL` and `ADMIN_PASSWORD`). When secrets are unset and zero admins exist in D1, a **one-time** inline first-run administrator setup form appears on `/auth` and locks permanently after the first admin is created. Every `/api/admin/*` route enforces authenticated `role === 'admin'` on the server.

---

## Project Structure

```text
├── migrations/
│   └── 0001_initial_schema.sql   # Cloudflare D1 schema (11 tables + indexes)
├── worker/
│   ├── types.ts                  # Standalone D1 & Worker env interfaces
│   ├── crypto.ts                 # Web Crypto PBKDF2-SHA256 & session token helpers
│   └── index.ts                  # Same-origin /api/* router + static asset fallback
├── public/
│   └── _headers                  # Security & caching headers (no _redirects loop!)
├── tests/
│   └── auth-worker.test.ts       # End-to-end auth, session & RBAC tests (bun:sqlite)
├── wrangler.jsonc                # Workers Static Assets + D1 binding configuration
├── src/
│   ├── admin/                    # 23-section Admin Dashboard (guarded by AdminRouteGuard)
│   ├── auth/                     # LoginForm, RegisterForm, AdminRouteGuard
│   ├── components/               # Header, Sidebar, Footer, modals, notifications
│   ├── context/                  # AuthContext (real /api/auth/*), Language, Platform
│   ├── creator/                  # Creator Studio
│   ├── pages/                    # Home, Category, Channel, VideoDetails, Auth, Purchase, Legal
│   ├── services/                 # apiConfig.ts, apiClient.ts, demoData.ts (catalog only)
│   ├── user/                     # User Dashboard (real PATCH /api/user/profile)
│   └── video/                    # VideoPlayer, VideoCard, AdUnlockModal
├── .env.example
├── package.json
├── bun.lock
└── vite.config.ts
```

---

## Cloudflare D1 Setup & Deployment Guide

### 1. Install dependencies & build frontend
```bash
bun install --frozen-lockfile
bun run build
```

### 2. Connected D1 database (`wrangler.jsonc`)
`pom-pom-group-db` is bound as `DB`:
```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "pom-pom-group-db",
    "database_id": "22c149a2-f0bf-424c-b7a7-d72941b83a03",
    "migrations_dir": "migrations"
  }
]
```

### 3. Apply database migrations
```bash
# Local D1 (for `npx wrangler dev`)
npx wrangler d1 migrations apply pom-pom-group-db --local

# Remote production D1
npx wrangler d1 migrations apply pom-pom-group-db --remote
```

### 4. Configure your independent Admin secrets (recommended)
```bash
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
# Optional:
npx wrangler secret put ADMIN_NAME
npx wrangler secret put ADMIN_MOBILE
```
*(If you skip setting these secrets, visiting `/auth` on a fresh database reveals a one-time Initial Administrator Setup form that permanently locks after creating the first admin account.)*

### 5. Run full-stack locally & deploy
```bash
# Local full-stack preview (frontend + /api/* Worker + local D1)
npx wrangler dev

# Deploy to Cloudflare Workers (Free tier)
bun run build && npx wrangler deploy
```

### Troubleshooting Deployment HTTP 401 Unauthorized

If the build succeeds (`vite build`) but deployment fails with **HTTP 401 Unauthorized**, Cloudflare rejected the deployment API authentication (or token permissions/scope):

1. **Create a scoped Cloudflare API Token** (*My Profile → API Tokens → Create Token → Custom Token*):
   - **Account → Workers Scripts → Edit**
   - **Account → D1 → Edit** (required for the `DB` binding & migrations)
   - **Account → Account Settings → Read**
   - **Account Resources**: Include your target Cloudflare account
   - *(Optional, custom domain only)* **Zone → Workers Routes → Edit**
2. **Configure deployment secrets** (never commit them to GitHub):
   - `CLOUDFLARE_API_TOKEN` — exact token value (no quotes, no leading/trailing spaces)
   - `CLOUDFLARE_ACCOUNT_ID` — exact Account ID from the Cloudflare dashboard right sidebar
   - If using Cloudflare **Workers Builds**, re-select/replace the **API token** under **Settings → Builds → Build configuration** (do not leave an expired or deleted token).
   - Remove any conflicting `CLOUDFLARE_API_KEY` / `CLOUDFLARE_EMAIL` variables, or re-run `npx wrangler logout && npx wrangler login` locally.
3. **Confirm Worker name & D1 database ID in `wrangler.jsonc`**:
   - `"name"` must match your existing Cloudflare Worker (`pom-pom-group-frontend`).
   - `"database_id"` is already set to `22c149a2-f0bf-424c-b7a7-d72941b83a03` (`pom-pom-group-db`, binding `DB`).
   - After deploying, open `/api/health` on your Worker URL and confirm `{ "ok": true, "dbBound": true, "schemaReady": true }`.

---

## Verification & Auth Tests

Run the real end-to-end backend auth test suite (uses an in-memory SQLite database initialized directly from `migrations/0001_initial_schema.sql`):

```bash
bun test tests/auth-worker.test.ts
```

Covers:
- First-run admin setup status & one-time claim lockout (`403` on repeat)
- Registration validation (Full Name, Email, Mobile, Password, Confirm Password), PBKDF2 hashing, duplicate email/mobile rejection (`409`), hardcoded `role = 'user'`
- Login with Email + Password and Mobile + Password (rejecting wrong passwords with `401`)
- HTTP-only session cookie persistence (`GET /api/auth/session`)
- Logout session revocation from D1
- Strict RBAC (`403` for normal users on `/api/admin/*`, `200` for admin)
- User profile updates (`PATCH /api/user/profile`) & library endpoints (like, save, watch history, comments)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` Worker secret login & registration reservation

---

## Cloudflare Free Tier Limits

- **Cloudflare Workers**: 100,000 requests/day, 10 ms CPU time per invocation on free plan (Web Crypto PBKDF2 runs natively on Cloudflare's runtime).
- **Cloudflare D1**: 5 million row reads/day, 100,000 row writes/day, 5 GB total storage across databases (free tier).
- **Workers Static Assets**: Unlimited static requests served from edge; only `/api/*` invokes the Worker script (`run_worker_first: ["/api/*"]`).

---

## GitHub & Security Checklist

- [x] `public/_redirects` removed (no Error `100324` infinite loop); SPA fallback handled by `wrangler.jsonc`.
- [x] `public/_headers` preserved for security and static asset caching.
- [x] `.env.example` contains zero secrets; `.gitignore` excludes `.env*`, `.dev.vars`, `node_modules/`, `dist/`, `.wrangler/`.
- [x] No client-side admin bypasses, mock logins, or hardcoded admin emails/passwords.
- [x] `bun.lock` stays synchronized with `package.json`.
