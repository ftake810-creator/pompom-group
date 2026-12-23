import {
  constantTimeEqualText,
  generateId,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './crypto';
import type { DbUserRow, PublicUserPayload, UserRole, WorkerEnv } from './types';

const SESSION_COOKIE_NAME = 'ppg_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days persistent login
const AVATAR_TONES = [
  'from-[#ED073B] to-[#6B0520]',
  'from-[#FF426B] to-[#3B0816]',
  'from-[#9A1B3B] to-[#1D1D28]',
  'from-[#C81D4E] to-[#26121C]',
];

const ADS_PER_VIDEO = 5;

const PLATFORM_AD_URLS: readonly string[] = [
  'https://arwf.org/4/268e1645e2ede4000fc61453e86fca74',
  'https://auctionr.org/4/931f2541af80c6c6e5d06dd24fcadfb4',
  'https://auctionr.org/4/9d52a84cdfb6ee6230ce78f4c984391c',
  'https://asiafilm.org/4/2c1e1bb91c12e81780e7491f051473df',
  'https://auctionr.org/4/1a25dcded776850c679bf930fef410ce',
  'https://asiafilm.org/4/c133f85ee844bb9b38d4ba07495b9f30',
  'https://asiafilm.org/4/3bd80e4a46fc298c2401cc0798e0e870',
  'https://asiafilm.org/4/4afe6519d68bdd1362edcd80ecfa3057',
  'https://asiafilm.org/4/0c01dd0141ed410962c5b4a9eb0a86c8',
  'https://auctionr.org/4/93b175fb00b5407f2dfa6456ae852e7c',
  'https://asiafilm.org/4/2f2c61836d6e9328ab3485b65d8b3fae',
];

function pickRandomUniqueAdUrls(count = ADS_PER_VIDEO): string[] {
  const arr = [...PLATFORM_AD_URLS];
  for (let i = arr.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

function pickConsistentAdUrls(videoId: string, count = ADS_PER_VIDEO): string[] {
  let seed = 2166136261;
  for (let i = 0; i < videoId.length; i++) {
    seed ^= videoId.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 1_000_000) / 1_000_000;
  };
  const arr = [...PLATFORM_AD_URLS];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

/**
 * Reads the authorized admin email strictly from the server-side environment secret (`env.ADMIN_EMAIL`).
 * Never hardcoded in source code and never returned in API responses.
 */
function getConfiguredAdminEmail(env: WorkerEnv): string | null {
  const raw = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  return raw && isValidEmail(raw) ? raw : null;
}

function isAuthorizedAdminEmail(env: WorkerEnv, email: string): boolean {
  const configured = getConfiguredAdminEmail(env);
  if (!configured) return false;
  return constantTimeEqualText(normalizeEmail(email), configured);
}

const REQUIRED_TABLES = [
  'users',
  'sessions',
  'creators',
  'videos',
  'subscriptions',
  'advertisements',
  'video_unlocks',
  'comments',
  'likes',
  'saved_videos',
  'watch_history',
] as const;

/**
 * Repeatable, non-destructive DDL matching migrations/0001_initial_schema.sql.
 * Never drops, truncates, or alters existing user records.
 */
const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    mobile TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'creator', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
    avatar_tone TEXT NOT NULL DEFAULT 'from-[#ED073B] to-[#6B0520]',
    membership_plan_id TEXT,
    membership_expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,
  `CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    user_agent TEXT,
    ip_prefix TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS creators (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    handle TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    logo_url TEXT,
    banner_url TEXT,
    accent_tone TEXT NOT NULL DEFAULT 'from-[#ED073B] to-[#6B0520]',
    subscribers_count INTEGER NOT NULL DEFAULT 0,
    total_views INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('active', 'suspended', 'pending')),
    verified INTEGER NOT NULL DEFAULT 0,
    consent_declared INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_creators_owner ON creators(owner_user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_creators_status ON creators(status)`,
  `CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    title_en TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    description_en TEXT NOT NULL DEFAULT '',
    description_bn TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    likes_count INTEGER NOT NULL DEFAULT 0,
    category_slug TEXT NOT NULL,
    access_type TEXT NOT NULL DEFAULT 'free' CHECK (access_type IN ('free', 'ad_gated', 'premium')),
    price_bdt INTEGER,
    download_allowed INTEGER NOT NULL DEFAULT 0,
    age_restricted INTEGER NOT NULL DEFAULT 0,
    ad_group_id TEXT,
    assigned_ad_urls_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('approved', 'pending', 'rejected', 'removed')),
    consent_declared INTEGER NOT NULL DEFAULT 0,
    protected_stream_key TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (channel_id) REFERENCES creators(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status)`,
  `CREATE INDEX IF NOT EXISTS idx_videos_category ON videos(category_slug)`,
  `CREATE INDEX IF NOT EXISTS idx_videos_channel ON videos(channel_id)`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    channel_id TEXT,
    plan_id TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'expired', 'cancelled')),
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (channel_id) REFERENCES creators(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_user_channel ON subscriptions(user_id, channel_id) WHERE channel_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS advertisements (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL DEFAULT 'grp-standard',
    sort_order INTEGER NOT NULL DEFAULT 1,
    title_en TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    network_name TEXT NOT NULL DEFAULT 'Partner Network',
    target_url TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    impressions INTEGER NOT NULL DEFAULT 0,
    verified_completions INTEGER NOT NULL DEFAULT 0,
    required_ads INTEGER NOT NULL DEFAULT 5,
    countdown_seconds INTEGER NOT NULL DEFAULT 5,
    unlock_duration_minutes INTEGER NOT NULL DEFAULT 60,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ads_group_order ON advertisements(group_id, sort_order)`,
  `CREATE TABLE IF NOT EXISTS video_unlocks (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    video_id TEXT NOT NULL,
    group_id TEXT NOT NULL DEFAULT 'grp-standard',
    completed_ad_ids_json TEXT NOT NULL DEFAULT '[]',
    last_step_at TEXT,
    unlocked_until TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_video_unlocks_user_video ON video_unlocks(user_id, video_id)`,
  `CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    likes_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'flagged', 'removed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_comments_video ON comments(video_id)`,
  `CREATE TABLE IF NOT EXISTS likes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, video_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS saved_videos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, video_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS watch_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    progress_sec INTEGER NOT NULL DEFAULT 0,
    watched_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, video_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_watch_history_user ON watch_history(user_id, watched_at DESC)`,
];

const initializedDbs = new WeakSet<object>();

async function ensureRequiredSchema(db: WorkerEnv['DB']): Promise<void> {
  if (initializedDbs.has(db)) return;
  for (const statement of SCHEMA_STATEMENTS) {
    await db.prepare(statement).run();
  }

  // Safely add assigned_ad_urls_json on pre-existing D1 databases without deleting data
  const columns = await db.prepare(`PRAGMA table_info(videos)`).all<{ name: string }>();
  const hasAssignedAds = columns.results.some((c) => c.name === 'assigned_ad_urls_json');
  if (!hasAssignedAds) {
    await db
      .prepare(`ALTER TABLE videos ADD COLUMN assigned_ad_urls_json TEXT NOT NULL DEFAULT '[]'`)
      .run();
  }

  // Seed all 11 platform advertisement URLs idempotently (never deletes/overwrites existing slots)
  for (let i = 0; i < PLATFORM_AD_URLS.length; i++) {
    const adUrl = PLATFORM_AD_URLS[i];
    const num = String(i + 1).padStart(2, '0');
    let host = 'Partner Network';
    try {
      host = new URL(adUrl).hostname;
    } catch {
      // keep default
    }
    await db
      .prepare(
        `INSERT OR IGNORE INTO advertisements (
           id, group_id, sort_order, title_en, title_bn, network_name, target_url,
           enabled, required_ads, countdown_seconds, unlock_duration_minutes
         ) VALUES (?, 'grp-standard', ?, ?, ?, ?, ?, 1, 5, 5, 60)`
      )
      .bind(`ad-pool-${num}`, i + 1, `Sponsor Link ${num}`, `স্পনসর লিংক ${num}`, host, adUrl)
      .run();
  }

  initializedDbs.add(db);
}

async function getMissingTables(db: WorkerEnv['DB']): Promise<string[]> {
  const res = await db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
    .all<{ name: string }>();
  const existing = new Set(res.results.map((r) => r.name));
  return REQUIRED_TABLES.filter((tableName) => !existing.has(tableName));
}

function logSafeError(context: string, path: string, method: string, err: unknown): void {
  const errorName = err instanceof Error ? err.name : 'UnknownError';
  const rawMessage = err instanceof Error ? err.message : String(err);
  // Strip any accidental long SQL/token fragments and never log request bodies or env secrets.
  const safeMessage = rawMessage.slice(0, 240);
  console.error('[PPG_WORKER_ERROR]', { context, path, method, errorName, safeMessage });
}

function mapApiErrorResponse(
  err: unknown,
  path: string,
  method: string,
  cors: Record<string, string>
): Response {
  logSafeError('api_handler', path, method, err);
  const rawMessage = err instanceof Error ? err.message : '';
  const lower = rawMessage.toLowerCase();

  if (lower.includes('unique constraint failed') && lower.includes('users.email')) {
    return jsonResponse(
      { error: 'An account with this email already exists.', code: 'EMAIL_EXISTS' },
      { status: 409, headers: cors }
    );
  }
  if (lower.includes('unique constraint failed') && lower.includes('users.mobile')) {
    return jsonResponse(
      { error: 'An account with this mobile number already exists.', code: 'MOBILE_EXISTS' },
      { status: 409, headers: cors }
    );
  }
  if (lower.includes('unique constraint failed')) {
    return jsonResponse(
      { error: 'A record with those details already exists.', code: 'DUPLICATE_RECORD' },
      { status: 409, headers: cors }
    );
  }
  if (lower.includes('no such table')) {
    return jsonResponse(
      {
        error:
          'Required D1 database tables are missing on pom-pom-group-db. Apply migrations/0001_initial_schema.sql in Cloudflare D1.',
        code: 'DB_SCHEMA_MISSING',
      },
      { status: 503, headers: cors }
    );
  }
  if (lower.includes('no such column')) {
    return jsonResponse(
      {
        error:
          'Database schema is out of date. Apply the safe migration without deleting existing user records.',
        code: 'DB_SCHEMA_OUTDATED',
      },
      { status: 503, headers: cors }
    );
  }

  return jsonResponse(
    {
      error: 'Account service encountered a database error. Please try again shortly.',
      code: 'INTERNAL_DB_ERROR',
    },
    { status: 500, headers: cors }
  );
}

function jsonResponse(
  data: unknown,
  init: { status?: number; headers?: Record<string, string>; setCookie?: string } = {}
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...init.headers,
  });
  if (init.setCookie) {
    headers.append('Set-Cookie', init.setCookie);
  }
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers,
  });
}

function getCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin) return {};

  const reqUrl = new URL(request.url);
  if (origin === reqUrl.origin) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      Vary: 'Origin',
    };
  }

  const allowedList = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedList.includes(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      Vary: 'Origin',
    };
  }

  return {};
}

function verifyCsrf(request: Request, env: WorkerEnv): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const origin = request.headers.get('Origin');
  if (!origin) {
    // Allow non-browser / server-to-server requests carrying custom header
    return request.headers.get('X-Requested-With') === 'XMLHttpRequest';
  }

  const reqUrl = new URL(request.url);
  if (origin === reqUrl.origin) return true;

  const allowedList = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return allowedList.includes(origin);
}

function buildSessionCookie(request: Request, rawToken: string, maxAgeSeconds: number): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    rawToken
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureFlag}`;
}

function buildClearCookie(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
}

function parseCookieToken(request: Request): string | null {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeMobile(mobile: string): string {
  return mobile.replace(/[\s\-()]/g, '').trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidMobile(mobile: string): boolean {
  const digits = mobile.replace(/\+/g, '');
  return digits.length >= 10 && digits.length <= 15 && /^\d+$/.test(digits);
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function toPublicUser(env: WorkerEnv, row: DbUserRow): Promise<PublicUserPayload> {
  let subscribedChannelIds: string[] = [];
  try {
    const subs = await env.DB.prepare(
      `SELECT channel_id FROM subscriptions WHERE user_id = ? AND channel_id IS NOT NULL AND status = 'active'`
    )
      .bind(row.id)
      .all<{ channel_id: string }>();
    subscribedChannelIds = subs.results.map((r) => r.channel_id);
  } catch (err) {
    logSafeError('toPublicUser_subscriptions', '/api/auth', 'SELECT', err);
  }

  // Enforce server-secret authorized admin email on every serialized user payload
  const safeRole =
    row.role === 'admin' && !isAuthorizedAdminEmail(env, row.email) ? 'user' : row.role;

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    mobile: row.mobile,
    avatarTone: row.avatar_tone || AVATAR_TONES[0],
    role: safeRole,
    status: row.status,
    joinedAt: (row.created_at ?? new Date().toISOString()).slice(0, 10),
    membershipPlanId: row.membership_plan_id ?? undefined,
    membershipExpiresAt: row.membership_expires_at ?? undefined,
    verifiedByBackend: true,
    purchasedVideoIds: [],
    subscribedChannelIds,
  };
}

async function createSession(env: WorkerEnv, request: Request, userId: string): Promise<string> {
  const rawToken = generateSessionToken();
  const tokenHash = await hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const userAgent = (request.headers.get('User-Agent') ?? '').slice(0, 200);
  const ip = (request.headers.get('CF-Connecting-IP') ?? '').split('.').slice(0, 3).join('.');

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, ip_prefix)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId('ses'), userId, tokenHash, expiresAt, userAgent, ip)
    .run();

  return rawToken;
}

async function getAuthenticatedUser(env: WorkerEnv, request: Request): Promise<DbUserRow | null> {
  const rawToken = parseCookieToken(request);
  if (!rawToken) return null;

  const tokenHash = await hashSessionToken(rawToken);
  const row = await env.DB.prepare(
    `SELECT u.*, s.expires_at AS session_expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
     LIMIT 1`
  )
    .bind(tokenHash)
    .first<DbUserRow & { session_expires_at: string }>();

  if (!row) return null;

  if (new Date(row.session_expires_at).getTime() <= Date.now()) {
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    return null;
  }

  if (row.status === 'suspended') {
    return null;
  }

  return row;
}

function hasEnvAdminConfigured(env: WorkerEnv): boolean {
  return Boolean(
    getConfiguredAdminEmail(env) && env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 8
  );
}

async function adminExistsInDb(env: WorkerEnv): Promise<boolean> {
  const configuredEmail = getConfiguredAdminEmail(env);
  if (!configuredEmail) return false;
  const existing = await env.DB.prepare(
    `SELECT id FROM users WHERE role = 'admin' AND LOWER(email) = ? LIMIT 1`
  )
    .bind(configuredEmail)
    .first<{ id: string }>();
  return Boolean(existing);
}

export async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const cors = getCorsHeaders(request, env);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (!verifyCsrf(request, env)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, { status: 403, headers: cors });
  }

  // Health check (read-only: reports DB binding & missing tables without leaking secrets)
  if (path === '/api/health' && method === 'GET') {
    if (!env.DB) {
      return jsonResponse(
        {
          ok: false,
          service: 'pom-pom-group-api',
          database: 'pom-pom-group-db',
          dbBound: false,
          schemaReady: false,
          missingTables: [...REQUIRED_TABLES],
        },
        { status: 503, headers: cors }
      );
    }
    try {
      const missingTables = await getMissingTables(env.DB);
      const schemaReady = missingTables.length === 0;
      return jsonResponse(
        {
          ok: schemaReady,
          service: 'pom-pom-group-api',
          database: 'pom-pom-group-db',
          dbBound: true,
          schemaReady,
          missingTables,
        },
        { status: schemaReady ? 200 : 503, headers: cors }
      );
    } catch (err) {
      logSafeError('health_check', path, method, err);
      return jsonResponse(
        {
          ok: false,
          service: 'pom-pom-group-api',
          database: 'pom-pom-group-db',
          dbBound: true,
          schemaReady: false,
          error: 'Unable to inspect Cloudflare D1 database tables.',
        },
        { status: 500, headers: cors }
      );
    }
  }

  if (!env.DB) {
    return jsonResponse(
      {
        error: 'Cloudflare D1 database binding (DB) is not configured on this Worker.',
        code: 'DB_BINDING_MISSING',
      },
      { status: 503, headers: cors }
    );
  }

  try {
    // Safely ensure missing tables exist without modifying or deleting any existing records
    await ensureRequiredSchema(env.DB);

  // ---------------------------------------------------------------------------
  // AUTH: Admin setup status (used for first-run admin claim when secrets unset)
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/admin-setup-status' && method === 'GET') {
    const hasConfiguredEmail = Boolean(getConfiguredAdminEmail(env));
    const envConfigured = hasEnvAdminConfigured(env);
    const dbHasAdmin = await adminExistsInDb(env);
    return jsonResponse(
      {
        envAdminConfigured: envConfigured,
        hasAdminAccount: envConfigured || dbHasAdmin,
        canClaimAdmin: hasConfiguredEmail && !envConfigured && !dbHasAdmin,
      },
      { headers: cors }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTH: One-time first-run Admin setup (locks itself permanently once claimed)
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/setup-admin' && method === 'POST') {
    if (!getConfiguredAdminEmail(env)) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }
    if (hasEnvAdminConfigured(env)) {
      return jsonResponse(
        { error: 'Administrator setup is unavailable.' },
        { status: 403, headers: cors }
      );
    }
    if (await adminExistsInDb(env)) {
      return jsonResponse(
        { error: 'Administrator setup is unavailable.' },
        { status: 403, headers: cors }
      );
    }

    const body = await readJsonBody<{
      fullName?: string;
      email?: string;
      mobile?: string;
      password?: string;
      confirmPassword?: string;
    }>(request);

    const fullName = (body?.fullName ?? '').trim();
    const email = normalizeEmail(body?.email ?? '');
    const mobile = normalizeMobile(body?.mobile ?? '');
    const password = body?.password ?? '';
    const confirmPassword = body?.confirmPassword ?? password;

    if (fullName.length < 2) {
      return jsonResponse({ error: 'Full name is required.' }, { status: 400, headers: cors });
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Enter a valid email address.' }, { status: 400, headers: cors });
    }
    if (!isAuthorizedAdminEmail(env, email)) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }
    if (!isValidMobile(mobile)) {
      return jsonResponse({ error: 'Enter a valid mobile number.' }, { status: 400, headers: cors });
    }
    if (password.length < 8) {
      return jsonResponse(
        { error: 'Admin password must be at least 8 characters.' },
        { status: 400, headers: cors }
      );
    }
    if (password !== confirmPassword) {
      return jsonResponse({ error: 'Passwords do not match.' }, { status: 400, headers: cors });
    }

    const existingConflict = await env.DB.prepare(
      `SELECT id FROM users WHERE email = ? OR mobile = ? LIMIT 1`
    )
      .bind(email, mobile)
      .first<{ id: string }>();
    if (existingConflict) {
      return jsonResponse(
        { error: 'That email or mobile number is already registered.' },
        { status: 409, headers: cors }
      );
    }

    const passwordHash = await hashPassword(password);
    const adminId = generateId('usr');
    await env.DB.prepare(
      `INSERT INTO users (id, full_name, email, mobile, password_hash, role, status, avatar_tone)
       VALUES (?, ?, ?, ?, ?, 'admin', 'active', ?)`
    )
      .bind(adminId, fullName, email, mobile, passwordHash, AVATAR_TONES[0])
      .run();

    const row = await env.DB.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
      .bind(adminId)
      .first<DbUserRow>();
    if (!row) {
      return jsonResponse({ error: 'Failed to create admin account.' }, { status: 500, headers: cors });
    }

    const rawToken = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload },
      { status: 201, headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS) }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTH: Register (always creates a normal 'user' account — never admin)
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/register' && method === 'POST') {
    const body = await readJsonBody<{
      fullName?: string;
      email?: string;
      mobile?: string;
      password?: string;
      confirmPassword?: string;
    }>(request);

    const fullName = (body?.fullName ?? '').trim();
    const email = normalizeEmail(body?.email ?? '');
    const mobile = normalizeMobile(body?.mobile ?? '');
    const password = body?.password ?? '';
    const confirmPassword = body?.confirmPassword ?? '';

    if (fullName.length < 2) {
      return jsonResponse({ error: 'Full name must be at least 2 characters.' }, { status: 400, headers: cors });
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Please enter a valid email address.' }, { status: 400, headers: cors });
    }
    if (!isValidMobile(mobile)) {
      return jsonResponse({ error: 'Please enter a valid mobile number (10–15 digits).' }, { status: 400, headers: cors });
    }
    if (password.length < 8) {
      return jsonResponse({ error: 'Password must be at least 8 characters long.' }, { status: 400, headers: cors });
    }
    if (password !== confirmPassword) {
      return jsonResponse({ error: 'Passwords do not match.' }, { status: 400, headers: cors });
    }

    // Silently prevent registering the server-configured admin email without revealing its status
    if (isAuthorizedAdminEmail(env, email)) {
      return jsonResponse(
        { error: 'An account with this email already exists.' },
        { status: 409, headers: cors }
      );
    }

    const existing = await env.DB.prepare(
      `SELECT email, mobile FROM users WHERE email = ? OR mobile = ? LIMIT 1`
    )
      .bind(email, mobile)
      .first<{ email: string; mobile: string }>();

    if (existing) {
      const msg =
        existing.email === email
          ? 'An account with this email already exists.'
          : 'An account with this mobile number already exists.';
      return jsonResponse({ error: msg }, { status: 409, headers: cors });
    }

    const userId = generateId('usr');
    const passwordHash = await hashPassword(password);
    const tone = AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)];

    // Role is hardcoded strictly to 'user' on the server
    await env.DB.prepare(
      `INSERT INTO users (id, full_name, email, mobile, password_hash, role, status, avatar_tone)
       VALUES (?, ?, ?, ?, ?, 'user', 'active', ?)`
    )
      .bind(userId, fullName, email, mobile, passwordHash, tone)
      .run();

    const row = await env.DB.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
      .bind(userId)
      .first<DbUserRow>();

    if (!row) {
      return jsonResponse({ error: 'Registration failed.' }, { status: 500, headers: cors });
    }

    const rawToken = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload },
      { status: 201, headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS) }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTH: Login (Email + Password OR Mobile Number + Password)
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody<{
      method?: 'email' | 'mobile';
      identifier?: string;
      password?: string;
    }>(request);

    const rawIdentifier = (body?.identifier ?? '').trim();
    const password = body?.password ?? '';

    if (!rawIdentifier || !password) {
      return jsonResponse(
        { error: 'Please provide your email/mobile number and password.' },
        { status: 400, headers: cors }
      );
    }

    const loginMethod =
      body?.method === 'mobile' || (!rawIdentifier.includes('@') && body?.method !== 'email')
        ? 'mobile'
        : 'email';

    const identifier =
      loginMethod === 'email' ? normalizeEmail(rawIdentifier) : normalizeMobile(rawIdentifier);

    // Server-configured admin login (strictly requires matching env.ADMIN_EMAIL & env.ADMIN_PASSWORD secrets)
    const configuredAdminEmail = getConfiguredAdminEmail(env);
    if (
      configuredAdminEmail &&
      hasEnvAdminConfigured(env) &&
      loginMethod === 'email' &&
      constantTimeEqualText(identifier, configuredAdminEmail)
    ) {
      const passwordOk = constantTimeEqualText(password, env.ADMIN_PASSWORD!);
      if (!passwordOk) {
        return jsonResponse({ error: 'Invalid credentials.' }, { status: 401, headers: cors });
      }

      let adminRow = await env.DB.prepare(`SELECT * FROM users WHERE email = ? LIMIT 1`)
        .bind(identifier)
        .first<DbUserRow>();

      const freshHash = await hashPassword(env.ADMIN_PASSWORD!);
      if (!adminRow) {
        const adminId = generateId('usr');
        let adminMobile = normalizeMobile(env.ADMIN_MOBILE ?? '0000000000');
        const mobileTaken = await env.DB.prepare(`SELECT id FROM users WHERE mobile = ? LIMIT 1`)
          .bind(adminMobile)
          .first<{ id: string }>();
        if (mobileTaken) {
          adminMobile = `adm_${generateId('m')}`;
        }
        await env.DB.prepare(
          `INSERT INTO users (id, full_name, email, mobile, password_hash, role, status, avatar_tone)
           VALUES (?, ?, ?, ?, ?, 'admin', 'active', ?)`
        )
          .bind(
            adminId,
            (env.ADMIN_NAME ?? 'POM POM GROUP Admin').trim(),
            identifier,
            adminMobile,
            freshHash,
            AVATAR_TONES[0]
          )
          .run();
        adminRow = await env.DB.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
          .bind(adminId)
          .first<DbUserRow>();
      } else if (adminRow.role !== 'admin' || adminRow.status !== 'active') {
        await env.DB.prepare(
          `UPDATE users SET role = 'admin', status = 'active', password_hash = ?, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(freshHash, adminRow.id)
          .run();
        adminRow = await env.DB.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
          .bind(adminRow.id)
          .first<DbUserRow>();
      }

      if (!adminRow) {
        return jsonResponse({ error: 'Unable to initialize admin session.' }, { status: 500, headers: cors });
      }

      const rawToken = await createSession(env, request, adminRow.id);
      const userPayload = await toPublicUser(env, adminRow);
      return jsonResponse(
        { user: userPayload },
        { headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS) }
      );
    }

    const row =
      loginMethod === 'email'
        ? await env.DB.prepare(`SELECT * FROM users WHERE email = ? LIMIT 1`)
            .bind(identifier)
            .first<DbUserRow>()
        : await env.DB.prepare(`SELECT * FROM users WHERE mobile = ? LIMIT 1`)
            .bind(identifier)
            .first<DbUserRow>();

    if (!row) {
      return jsonResponse({ error: 'Invalid credentials.' }, { status: 401, headers: cors });
    }

    if (row.status === 'suspended') {
      return jsonResponse(
        { error: 'This account has been suspended.' },
        { status: 403, headers: cors }
      );
    }

    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      return jsonResponse({ error: 'Invalid credentials.' }, { status: 401, headers: cors });
    }

    const rawToken = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload },
      { headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS) }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTH: Current Session Check & Logout
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/session' && method === 'GET') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return jsonResponse({ user: null }, { status: 401, headers: cors });
    }
    const userPayload = await toPublicUser(env, user);
    return jsonResponse({ user: userPayload }, { headers: cors });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const rawToken = parseCookieToken(request);
    if (rawToken) {
      const tokenHash = await hashSessionToken(rawToken);
      await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    }
    return jsonResponse(
      { ok: true },
      { headers: cors, setCookie: buildClearCookie(request) }
    );
  }

  // ---------------------------------------------------------------------------
  // USER: Profile Update & Library Persistence
  // ---------------------------------------------------------------------------
  if (path === '/api/user/profile' && method === 'PATCH') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });

    const body = await readJsonBody<{ fullName?: string; mobile?: string }>(request);
    const nextName = (body?.fullName ?? user.full_name).trim();
    const nextMobile = normalizeMobile(body?.mobile ?? user.mobile);

    if (nextName.length < 2) {
      return jsonResponse({ error: 'Name must be at least 2 characters.' }, { status: 400, headers: cors });
    }
    if (!isValidMobile(nextMobile)) {
      return jsonResponse({ error: 'Invalid mobile number.' }, { status: 400, headers: cors });
    }

    const mobileConflict = await env.DB.prepare(
      `SELECT id FROM users WHERE mobile = ? AND id != ? LIMIT 1`
    )
      .bind(nextMobile, user.id)
      .first<{ id: string }>();
    if (mobileConflict) {
      return jsonResponse({ error: 'Mobile number is already in use.' }, { status: 409, headers: cors });
    }

    await env.DB.prepare(
      `UPDATE users SET full_name = ?, mobile = ?, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(nextName, nextMobile, user.id)
      .run();

    const updated = await env.DB.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
      .bind(user.id)
      .first<DbUserRow>();
    return jsonResponse(
      { user: updated ? await toPublicUser(env, updated) : null },
      { headers: cors }
    );
  }

  if (path === '/api/user/library' && method === 'GET') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });

    const [likesRes, savedRes, historyRes, subsRes] = await Promise.all([
      env.DB.prepare(`SELECT video_id FROM likes WHERE user_id = ?`).bind(user.id).all<{ video_id: string }>(),
      env.DB.prepare(`SELECT video_id FROM saved_videos WHERE user_id = ? ORDER BY created_at DESC`).bind(user.id).all<{ video_id: string }>(),
      env.DB.prepare(`SELECT video_id FROM watch_history WHERE user_id = ? ORDER BY watched_at DESC LIMIT 30`).bind(user.id).all<{ video_id: string }>(),
      env.DB.prepare(`SELECT channel_id FROM subscriptions WHERE user_id = ? AND channel_id IS NOT NULL AND status = 'active'`).bind(user.id).all<{ channel_id: string }>(),
    ]);

    return jsonResponse(
      {
        likedVideoIds: likesRes.results.map((r) => r.video_id),
        savedVideoIds: savedRes.results.map((r) => r.video_id),
        watchHistoryIds: historyRes.results.map((r) => r.video_id),
        subscribedChannelIds: subsRes.results.map((r) => r.channel_id),
      },
      { headers: cors }
    );
  }

  // Toggle Like
  const likeMatch = path.match(/^\/api\/videos\/([^/]+)\/like$/);
  if (likeMatch && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    const videoId = decodeURIComponent(likeMatch[1]);

    const existing = await env.DB.prepare(`SELECT id FROM likes WHERE user_id = ? AND video_id = ? LIMIT 1`)
      .bind(user.id, videoId)
      .first<{ id: string }>();

    if (existing) {
      await env.DB.prepare(`DELETE FROM likes WHERE id = ?`).bind(existing.id).run();
      await env.DB.prepare(`UPDATE videos SET likes_count = MAX(0, likes_count - 1) WHERE id = ?`).bind(videoId).run();
      return jsonResponse({ liked: false }, { headers: cors });
    }

    await env.DB.prepare(`INSERT INTO likes (id, user_id, video_id) VALUES (?, ?, ?)`)
      .bind(generateId('lik'), user.id, videoId)
      .run();
    await env.DB.prepare(`UPDATE videos SET likes_count = likes_count + 1 WHERE id = ?`).bind(videoId).run();
    return jsonResponse({ liked: true }, { headers: cors });
  }

  // Toggle Saved Video
  const saveMatch = path.match(/^\/api\/videos\/([^/]+)\/save$/);
  if (saveMatch && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    const videoId = decodeURIComponent(saveMatch[1]);

    const existing = await env.DB.prepare(
      `SELECT id FROM saved_videos WHERE user_id = ? AND video_id = ? LIMIT 1`
    )
      .bind(user.id, videoId)
      .first<{ id: string }>();

    if (existing) {
      await env.DB.prepare(`DELETE FROM saved_videos WHERE id = ?`).bind(existing.id).run();
      return jsonResponse({ saved: false }, { headers: cors });
    }

    await env.DB.prepare(`INSERT INTO saved_videos (id, user_id, video_id) VALUES (?, ?, ?)`)
      .bind(generateId('sav'), user.id, videoId)
      .run();
    return jsonResponse({ saved: true }, { headers: cors });
  }

  // Record Watch History
  const historyMatch = path.match(/^\/api\/videos\/([^/]+)\/history$/);
  if (historyMatch && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    const videoId = decodeURIComponent(historyMatch[1]);

    await env.DB.prepare(
      `INSERT INTO watch_history (id, user_id, video_id, watched_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, video_id) DO UPDATE SET watched_at = datetime('now')`
    )
      .bind(generateId('his'), user.id, videoId)
      .run();
    return jsonResponse({ ok: true }, { headers: cors });
  }

  // Post Comment
  const commentMatch = path.match(/^\/api\/videos\/([^/]+)\/comments$/);
  if (commentMatch && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    const videoId = decodeURIComponent(commentMatch[1]);
    const body = await readJsonBody<{ content?: string }>(request);
    const content = (body?.content ?? '').trim();
    if (!content) {
      return jsonResponse({ error: 'Comment content is required.' }, { status: 400, headers: cors });
    }
    const id = generateId('cmt');
    await env.DB.prepare(
      `INSERT INTO comments (id, video_id, user_id, author_name, content, status)
       VALUES (?, ?, ?, ?, ?, 'visible')`
    )
      .bind(id, videoId, user.id, user.full_name, content.slice(0, 1500))
      .run();
    return jsonResponse(
      { comment: { id, videoId, userId: user.id, authorName: user.full_name, content, status: 'visible' } },
      { status: 201, headers: cors }
    );
  }

  // Video Upload (automatically assigns 5 unique random ads from the 11-URL pool)
  if (path === '/api/videos' && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    }
    const body = await readJsonBody<{
      id?: string;
      channelId?: string;
      titleEn?: string;
      titleBn?: string;
      descriptionEn?: string;
      descriptionBn?: string;
      categorySlug?: string;
      durationSec?: number;
      accessType?: 'free' | 'ad_gated' | 'premium';
      priceBdt?: number;
      ageRestricted?: boolean;
      consentDeclared?: boolean;
    }>(request);

    const titleEn = (body?.titleEn ?? '').trim();
    if (!titleEn) {
      return jsonResponse({ error: 'Video title is required.' }, { status: 400, headers: cors });
    }

    // Ensure uploader has a creator channel row so foreign keys succeed cleanly
    let channelId = (body?.channelId ?? '').trim();
    const existingChannel = channelId
      ? await env.DB.prepare(`SELECT id FROM creators WHERE id = ? LIMIT 1`)
          .bind(channelId)
          .first<{ id: string }>()
      : await env.DB.prepare(`SELECT id FROM creators WHERE owner_user_id = ? LIMIT 1`)
          .bind(user.id)
          .first<{ id: string }>();

    if (existingChannel) {
      channelId = existingChannel.id;
    } else {
      channelId = generateId('ch');
      const handleBase = user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'creator';
      await env.DB.prepare(
        `INSERT INTO creators (id, owner_user_id, name, handle, status, verified, consent_declared)
         VALUES (?, ?, ?, ?, 'active', 0, ?)`
      )
        .bind(channelId, user.id, user.full_name, `@${handleBase}_${channelId.slice(-4)}`, body?.consentDeclared ? 1 : 0)
        .run();
    }

    // Always ignore any client-provided ad list and pick 5 random unique URLs server-side
    const assignedAdUrls = pickRandomUniqueAdUrls(ADS_PER_VIDEO);
    const videoId = body?.id && /^[a-zA-Z0-9_-]{3,64}$/.test(body.id) ? body.id : generateId('vid');
    const accessType =
      body?.accessType === 'premium' || body?.accessType === 'ad_gated' ? body.accessType : 'free';

    await env.DB.prepare(
      `INSERT INTO videos (
         id, channel_id, title_en, title_bn, description_en, description_bn,
         duration_sec, category_slug, access_type, price_bdt, age_restricted,
         ad_group_id, assigned_ad_urls_json, status, consent_declared
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grp-standard', ?, 'pending', ?)`
    )
      .bind(
        videoId,
        channelId,
        titleEn.slice(0, 160),
        (body?.titleBn ?? titleEn).trim().slice(0, 160),
        (body?.descriptionEn ?? '').trim().slice(0, 2000),
        (body?.descriptionBn ?? body?.descriptionEn ?? '').trim().slice(0, 2000),
        Math.max(0, Number(body?.durationSec ?? 0) || 0),
        (body?.categorySlug ?? 'entertainment').trim().slice(0, 60),
        accessType,
        accessType === 'premium' ? Math.max(0, Number(body?.priceBdt ?? 299) || 299) : null,
        body?.ageRestricted ? 1 : 0,
        JSON.stringify(assignedAdUrls),
        body?.consentDeclared ? 1 : 0
      )
      .run();

    return jsonResponse(
      {
        video: {
          id: videoId,
          channelId,
          titleEn,
          titleBn: (body?.titleBn ?? titleEn).trim(),
          accessType,
          status: 'pending',
          assignedAdUrls,
        },
      },
      { status: 201, headers: cors }
    );
  }

  // Get consistent 5 assigned advertisement URLs for a video
  const videoAdsMatch = path.match(/^\/api\/videos\/([^/]+)\/ads$/);
  if (videoAdsMatch && method === 'GET') {
    const videoId = decodeURIComponent(videoAdsMatch[1]);
    const videoRow = await env.DB.prepare(
      `SELECT id, assigned_ad_urls_json FROM videos WHERE id = ? LIMIT 1`
    )
      .bind(videoId)
      .first<{ id: string; assigned_ad_urls_json: string | null }>();

    if (videoRow) {
      let parsed: string[] = [];
      try {
        const rawArr = JSON.parse(videoRow.assigned_ad_urls_json || '[]');
        if (Array.isArray(rawArr)) {
          parsed = rawArr.filter((u): u is string => typeof u === 'string' && isSafeHttpUrl(u));
        }
      } catch {
        parsed = [];
      }
      if (parsed.length < ADS_PER_VIDEO) {
        parsed = pickRandomUniqueAdUrls(ADS_PER_VIDEO);
        await env.DB.prepare(`UPDATE videos SET assigned_ad_urls_json = ? WHERE id = ?`)
          .bind(JSON.stringify(parsed), videoRow.id)
          .run();
      }
      return jsonResponse({ videoId, assignedAdUrls: parsed.slice(0, ADS_PER_VIDEO) }, { headers: cors });
    }

    // Consistent fallback for catalog videos not yet inserted in D1
    return jsonResponse(
      { videoId, assignedAdUrls: pickConsistentAdUrls(videoId, ADS_PER_VIDEO) },
      { headers: cors }
    );
  }

  // Get saved unlock/link-visit session for a video
  const unlockSessionMatch = path.match(/^\/api\/ad-unlock\/session\/([^/]+)$/);
  if (unlockSessionMatch && method === 'GET') {
    const videoId = decodeURIComponent(unlockSessionMatch[1]);
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return jsonResponse({ completedAdIds: [], unlockedUntil: null, verificationMode: 'link_visit' }, { headers: cors });
    }
    const row = await env.DB.prepare(
      `SELECT completed_ad_ids_json, unlocked_until FROM video_unlocks
       WHERE user_id = ? AND video_id = ? ORDER BY created_at DESC LIMIT 1`
    )
      .bind(user.id, videoId)
      .first<{ completed_ad_ids_json: string | null; unlocked_until: string | null }>();
    let completedAdIds: string[] = [];
    try {
      const rawArr = JSON.parse(row?.completed_ad_ids_json || '[]');
      if (Array.isArray(rawArr)) completedAdIds = rawArr.filter((x): x is string => typeof x === 'string');
    } catch {
      completedAdIds = [];
    }
    return jsonResponse(
      {
        videoId,
        completedAdIds,
        unlockedUntil: row?.unlocked_until ?? null,
        verificationMode: 'link_visit',
      },
      { headers: cors }
    );
  }

  // Five-Ad Link-Visit Step Recording (honest: never claims verified third-party view)
  if (path === '/api/ad-unlock/step/verify' && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    const body = await readJsonBody<{
      videoId?: string;
      adId?: string;
      adUrl?: string;
      stepOrder?: number;
    }>(request);
    const videoId = (body?.videoId ?? '').trim();
    const adId = (body?.adId ?? '').trim();
    const adUrl = (body?.adUrl ?? '').trim();
    const stepOrder = Number(body?.stepOrder ?? 0);

    if (!videoId || !adId || !Number.isInteger(stepOrder) || stepOrder < 1) {
      return jsonResponse(
        { recorded: false, verified: false, verifiedView: false, error: 'Invalid ad step request.' },
        { status: 400, headers: cors }
      );
    }

    const adRow = await env.DB.prepare(
      `SELECT id, group_id, required_ads, countdown_seconds, unlock_duration_minutes, enabled
       FROM advertisements WHERE id = ? OR target_url = ? LIMIT 1`
    )
      .bind(adId, adUrl)
      .first<{
        id: string;
        group_id: string;
        required_ads: number;
        countdown_seconds: number;
        unlock_duration_minutes: number;
        enabled: number;
      }>();

    const inPlatformPool = PLATFORM_AD_URLS.includes(adUrl);
    if (!adRow && !inPlatformPool) {
      return jsonResponse(
        {
          recorded: false,
          verified: false,
          verifiedView: false,
          error: 'Advertisement slot is not configured.',
        },
        { status: 400, headers: cors }
      );
    }

    if (adRow && adRow.enabled !== 1) {
      return jsonResponse(
        {
          recorded: false,
          verified: false,
          verifiedView: false,
          error: 'Advertisement slot is disabled.',
        },
        { status: 400, headers: cors }
      );
    }

    const now = Date.now();
    const requiredAds = adRow?.required_ads ?? ADS_PER_VIDEO;
    const unlockDurationMinutes = adRow?.unlock_duration_minutes ?? 60;
    const groupId = adRow?.group_id ?? 'grp-standard';
    const effectiveAdId = adRow?.id ?? adId;

    let completed: string[] = [];
    let unlockedUntil: string | null = null;

    if (user) {
      // Only persist in video_unlocks if the video row exists (avoids FK failure for catalog demo videos)
      const videoExists = await env.DB.prepare(`SELECT id FROM videos WHERE id = ? LIMIT 1`)
        .bind(videoId)
        .first<{ id: string }>();

      if (videoExists) {
        const unlockRow = await env.DB.prepare(
          `SELECT id, completed_ad_ids_json, unlocked_until FROM video_unlocks
           WHERE user_id = ? AND video_id = ? ORDER BY created_at DESC LIMIT 1`
        )
          .bind(user.id, videoId)
          .first<{
            id: string;
            completed_ad_ids_json: string;
            unlocked_until: string | null;
          }>();

        try {
          const parsed = JSON.parse(unlockRow?.completed_ad_ids_json || '[]');
          if (Array.isArray(parsed)) {
            completed = parsed.filter((x): x is string => typeof x === 'string');
          }
        } catch {
          completed = [];
        }

        if (!completed.includes(effectiveAdId)) {
          completed.push(effectiveAdId);
        }

        unlockedUntil =
          completed.length >= requiredAds
            ? new Date(now + unlockDurationMinutes * 60 * 1000).toISOString()
            : unlockRow?.unlocked_until ?? null;

        if (unlockRow) {
          await env.DB.prepare(
            `UPDATE video_unlocks
             SET completed_ad_ids_json = ?, last_step_at = ?, unlocked_until = ?
             WHERE id = ?`
          )
            .bind(JSON.stringify(completed), new Date(now).toISOString(), unlockedUntil, unlockRow.id)
            .run();
        } else {
          await env.DB.prepare(
            `INSERT INTO video_unlocks (id, user_id, video_id, group_id, completed_ad_ids_json, last_step_at, unlocked_until)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              generateId('unl'),
              user.id,
              videoId,
              groupId,
              JSON.stringify(completed),
              new Date(now).toISOString(),
              unlockedUntil
            )
            .run();
        }
      }
    }

    if (adRow) {
      await env.DB.prepare(`UPDATE advertisements SET impressions = impressions + 1 WHERE id = ?`)
        .bind(adRow.id)
        .run();
    }

    return jsonResponse(
      {
        recorded: true,
        verified: true,
        verifiedView: false,
        verificationMode: 'link_visit',
        serverTimestamp: new Date(now).toISOString(),
        completedStepCount: completed.length || stepOrder,
        unlockedUntil: unlockedUntil ?? undefined,
      },
      { headers: cors }
    );
  }

  // ---------------------------------------------------------------------------
  // ADMIN: Strictly server-verified role === 'admin' matching env.ADMIN_EMAIL secret
  // ---------------------------------------------------------------------------
  if (path.startsWith('/api/admin/')) {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return jsonResponse({ error: 'Authentication required.' }, { status: 401, headers: cors });
    }
    if (user.role !== 'admin' || !isAuthorizedAdminEmail(env, user.email)) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }

    if (path === '/api/admin/overview' && method === 'GET') {
      const [usersCount, videosCount, creatorsCount, adsCount] = await Promise.all([
        env.DB.prepare(`SELECT COUNT(*) AS count FROM users`).first<{ count: number }>(),
        env.DB.prepare(`SELECT COUNT(*) AS count FROM videos`).first<{ count: number }>(),
        env.DB.prepare(`SELECT COUNT(*) AS count FROM creators`).first<{ count: number }>(),
        env.DB.prepare(`SELECT COUNT(*) AS count FROM advertisements`).first<{ count: number }>(),
      ]);
      return jsonResponse(
        {
          totalUsers: usersCount?.count ?? 0,
          totalVideos: videosCount?.count ?? 0,
          totalCreators: creatorsCount?.count ?? 0,
          totalAds: adsCount?.count ?? 0,
        },
        { headers: cors }
      );
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT id, full_name, email, mobile, role, status, avatar_tone, created_at
         FROM users ORDER BY created_at DESC LIMIT 200`
      ).all<Omit<DbUserRow, 'password_hash'>>();

      return jsonResponse(
        {
          users: rows.results.map((r) => ({
            id: r.id,
            fullName: r.full_name,
            email: r.email,
            mobile: r.mobile,
            role: r.role,
            status: r.status,
            avatarTone: r.avatar_tone,
            joinedAt: r.created_at.slice(0, 10),
          })),
        },
        { headers: cors }
      );
    }

    const userStatusMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
    if (userStatusMatch && method === 'PATCH') {
      const targetId = decodeURIComponent(userStatusMatch[1]);
      const body = await readJsonBody<{ status?: string }>(request);
      const nextStatus = body?.status;
      if (nextStatus !== 'active' && nextStatus !== 'suspended') {
        return jsonResponse({ error: 'Invalid status value.' }, { status: 400, headers: cors });
      }
      if (targetId === user.id && nextStatus === 'suspended') {
        return jsonResponse({ error: 'Cannot suspend your own admin account.' }, { status: 400, headers: cors });
      }
      await env.DB.prepare(
        `UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(nextStatus, targetId)
        .run();
      return jsonResponse({ ok: true, id: targetId, status: nextStatus }, { headers: cors });
    }

    if (path === '/api/admin/ads' && method === 'POST') {
      const body = await readJsonBody<{
        id?: string;
        groupId?: string;
        order?: number;
        titleEn?: string;
        titleBn?: string;
        networkName?: string;
        targetUrl?: string;
        enabled?: boolean;
        requiredAds?: number;
        countdownSeconds?: number;
        unlockDurationMinutes?: number;
      }>(request);

      const targetUrl = (body?.targetUrl ?? '').trim();
      if (!isSafeHttpUrl(targetUrl)) {
        return jsonResponse({ error: 'Only http:// and https:// URLs are allowed.' }, { status: 400, headers: cors });
      }
      const adId = body?.id || generateId('ad');
      await env.DB.prepare(
        `INSERT INTO advertisements (id, group_id, sort_order, title_en, title_bn, network_name, target_url, enabled, required_ads, countdown_seconds, unlock_duration_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title_en = excluded.title_en,
           title_bn = excluded.title_bn,
           network_name = excluded.network_name,
           target_url = excluded.target_url,
           enabled = excluded.enabled,
           required_ads = excluded.required_ads,
           countdown_seconds = excluded.countdown_seconds,
           unlock_duration_minutes = excluded.unlock_duration_minutes`
      )
        .bind(
          adId,
          body?.groupId ?? 'grp-standard',
          Number(body?.order ?? 1),
          (body?.titleEn ?? 'Sponsor Slot').trim(),
          (body?.titleBn ?? body?.titleEn ?? 'স্পনসর স্লট').trim(),
          (body?.networkName ?? 'Partner Network').trim(),
          targetUrl,
          body?.enabled === false ? 0 : 1,
          Number(body?.requiredAds ?? 5),
          Number(body?.countdownSeconds ?? 5),
          Number(body?.unlockDurationMinutes ?? 60)
        )
        .run();

      return jsonResponse({ ok: true, id: adId }, { status: 201, headers: cors });
    }
  }

  return jsonResponse({ error: 'API route not found.' }, { status: 404, headers: cors });
  } catch (err) {
    return mapApiErrorResponse(err, path, method, cors);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding unavailable.', { status: 500 });
  },
};
