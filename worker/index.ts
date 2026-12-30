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
const MEDIA_CHUNK_SIZE_BYTES = 512 * 1024; // 512 KB chunks (safely within D1 row limit)
const D1_FREE_TIER_BYTES = 500 * 1024 * 1024; // 500 MB Cloudflare D1 free tier database quota
const R2_FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB Cloudflare R2 free tier quota
const MAX_VIDEO_FILE_BYTES = 500 * 1024 * 1024; // 500 MB per video part with R2
const MAX_D1_VIDEO_FILE_BYTES = 80 * 1024 * 1024; // 80 MB per video part when using D1 fallback
const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per thumbnail/banner/logo

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/3gpp',
  'video/ogg',
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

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
  `CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL,
    asset_type TEXT NOT NULL CHECK (asset_type IN ('video', 'thumbnail', 'banner', 'logo')),
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    total_chunks INTEGER NOT NULL DEFAULT 1,
    uploaded_chunks INTEGER NOT NULL DEFAULT 0,
    storage_backend TEXT NOT NULL DEFAULT 'd1' CHECK (storage_backend IN ('d1', 'r2')),
    r2_key TEXT,
    status TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'ready', 'failed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_media_assets_type_status ON media_assets(asset_type, status)`,
  `CREATE INDEX IF NOT EXISTS idx_media_assets_owner ON media_assets(owner_user_id)`,
  `CREATE TABLE IF NOT EXISTS media_chunks (
    asset_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (asset_id, chunk_index),
    FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS video_parts (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    part_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    media_asset_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (video_id, part_number),
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_video_parts_video ON video_parts(video_id, part_number)`,
  `CREATE TABLE IF NOT EXISTS site_banners (
    id TEXT PRIMARY KEY,
    title_en TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    subtitle_en TEXT NOT NULL DEFAULT '',
    subtitle_bn TEXT NOT NULL DEFAULT '',
    image_asset_id TEXT,
    image_url TEXT NOT NULL,
    link_to TEXT NOT NULL DEFAULT '/',
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_site_banners_order ON site_banners(sort_order ASC)`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

const ALL_ADMIN_INSPECT_TABLES = [
  ...REQUIRED_TABLES,
  'media_assets',
  'media_chunks',
  'video_parts',
  'site_banners',
  'app_settings',
] as const;

const initializedDbs = new WeakSet<object>();

async function ensureColumn(
  db: WorkerEnv['DB'],
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const columns = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  if (!columns.results.some((c) => c.name === column)) {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

async function ensureRequiredSchema(db: WorkerEnv['DB']): Promise<void> {
  if (initializedDbs.has(db)) return;
  for (const statement of SCHEMA_STATEMENTS) {
    await db.prepare(statement).run();
  }

  // Safely add additive columns on pre-existing D1 databases without deleting data
  await ensureColumn(db, 'videos', 'assigned_ad_urls_json', `TEXT NOT NULL DEFAULT '[]'`);
  await ensureColumn(db, 'videos', 'banner_url', `TEXT`);
  await ensureColumn(db, 'videos', 'thumbnail_asset_id', `TEXT`);
  await ensureColumn(db, 'videos', 'banner_asset_id', `TEXT`);
  await ensureColumn(db, 'videos', 'featured_hero', `INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'videos', 'parts_count', `INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'videos', 'creator_display_name', `TEXT`);
  await ensureColumn(db, 'videos', 'content_type', `TEXT NOT NULL DEFAULT 'image_post'`);
  await ensureColumn(db, 'video_unlocks', 'pending_step_ad_id', `TEXT`);
  await ensureColumn(db, 'video_unlocks', 'pending_step_started_at', `TEXT`);
  await ensureColumn(db, 'users', 'can_upload', `INTEGER NOT NULL DEFAULT 1`);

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

function isHttpsRequest(request: Request): boolean {
  const proto = new URL(request.url).protocol;
  if (proto === 'https:') return true;
  const forwardedProto = (request.headers.get('X-Forwarded-Proto') ?? '').split(',')[0]?.trim().toLowerCase();
  if (forwardedProto === 'https') return true;
  const cfVisitor = request.headers.get('CF-Visitor') ?? '';
  if (/"scheme"\s*:\s*"https"/i.test(cfVisitor)) return true;
  return false;
}

function isCrossSiteRequest(request: Request, env: WorkerEnv): boolean {
  const fetchSite = (request.headers.get('Sec-Fetch-Site') ?? '').trim().toLowerCase();
  if (fetchSite === 'cross-site') return true;
  if (fetchSite === 'same-origin' || fetchSite === 'same-site' || fetchSite === 'none') {
    return false;
  }
  const origin = request.headers.get('Origin');
  if (origin) {
    const reqOrigin = new URL(request.url).origin;
    const fwdOrigin = getExpectedForwardedOrigin(request);
    if (origin !== reqOrigin && origin !== fwdOrigin && isOriginAllowed(request, env, origin)) {
      return true;
    }
    if (origin === reqOrigin || origin === fwdOrigin) {
      return false;
    }
  }
  // Default to cross-site compatible cookie flags on HTTPS when Fetch Metadata is absent
  return true;
}

function getExpectedForwardedOrigin(request: Request): string | null {
  const forwardedHost = (request.headers.get('X-Forwarded-Host') ?? request.headers.get('Host') ?? '')
    .split(',')[0]
    ?.trim();
  if (!forwardedHost) return null;
  const proto = isHttpsRequest(request) ? 'https' : 'http';
  return `${proto}://${forwardedHost}`;
}

function isOriginAllowed(request: Request, env: WorkerEnv, origin: string): boolean {
  const reqUrl = new URL(request.url);
  if (origin === reqUrl.origin) return true;

  const forwardedOrigin = getExpectedForwardedOrigin(request);
  if (forwardedOrigin && origin === forwardedOrigin) return true;

  const allowedList = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return allowedList.includes(origin);
}

function getCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin) return {};

  if (isOriginAllowed(request, env, origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    };
  }

  return {};
}

function parseBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token || token.length > 512) return null;
  return token;
}

function verifyCsrf(request: Request, env: WorkerEnv): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  // Explicit Bearer token headers are never auto-attached cross-site by browsers.
  if (parseBearerToken(request)) return true;

  const origin = request.headers.get('Origin');
  if (!origin) {
    // Allow non-browser / same-origin requests carrying custom header
    return request.headers.get('X-Requested-With') === 'XMLHttpRequest';
  }

  return isOriginAllowed(request, env, origin);
}

function buildSessionCookie(
  request: Request,
  rawToken: string,
  maxAgeSeconds: number,
  env?: WorkerEnv
): string {
  const isHttps = isHttpsRequest(request);
  if (isHttps) {
    const crossSite = env ? isCrossSiteRequest(request, env) : true;
    if (crossSite) {
      return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        rawToken
      )}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
    }
    return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      rawToken
    )}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    rawToken
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function buildClearCookie(request: Request, env?: WorkerEnv): string {
  const isHttps = isHttpsRequest(request);
  if (isHttps) {
    const crossSite = env ? isCrossSiteRequest(request, env) : true;
    if (crossSite) {
      return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
    }
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  }
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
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

function extractAuthToken(request: Request): string | null {
  return parseBearerToken(request) ?? parseCookieToken(request);
}

function authFailedResponse(request: Request, cors: Record<string, string>): Response {
  const hasToken = Boolean(extractAuthToken(request));
  return jsonResponse(
    {
      code: hasToken ? 'SESSION_EXPIRED' : 'AUTH_REQUIRED',
      error: hasToken
        ? 'Your session has expired. Please sign in again.'
        : 'Authentication required.',
    },
    { status: 401, headers: cors }
  );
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
    canUpload: row.can_upload === undefined ? true : row.can_upload === 1,
    joinedAt: (row.created_at ?? new Date().toISOString()).slice(0, 10),
    membershipPlanId: row.membership_plan_id ?? undefined,
    membershipExpiresAt: row.membership_expires_at ?? undefined,
    verifiedByBackend: true,
    purchasedVideoIds: [],
    subscribedChannelIds,
  };
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\- ]+/g, '_').trim();
  return cleaned.slice(0, 120) || 'upload.bin';
}

function isSafeRelativeOrHttpUrl(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  if (t.startsWith('/api/media/') || (t.startsWith('/') && !t.startsWith('//'))) return true;
  return isSafeHttpUrl(t);
}

function parseByteRange(rangeHeader: string | null, totalSize: number): { start: number; end: number } | null {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const spec = rangeHeader.slice(6).split(',')[0]?.trim() ?? '';
  const match = spec.match(/^(\d*)-(\d*)$/);
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  let start = 0;
  let end = totalSize - 1;
  if (startStr && endStr) {
    start = Number(startStr);
    end = Number(endStr);
  } else if (startStr) {
    start = Number(startStr);
  } else if (endStr) {
    const suffix = Number(endStr);
    start = Math.max(0, totalSize - suffix);
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
    return null;
  }
  return { start, end: Math.min(end, totalSize - 1) };
}

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) {
    return new Uint8Array(raw as number[]);
  }
  return new Uint8Array(0);
}

interface StorageSummary {
  provider: 'r2' | 'd1';
  providerLabel: string;
  quotaBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  videoBytes: number;
  thumbnailBytes: number;
  bannerBytes: number;
  logoBytes: number;
  assetCount: number;
  videoFileCount: number;
  thumbnailFileCount: number;
  bannerFileCount: number;
  logoFileCount: number;
  chunkSizeBytes: number;
  maxVideoBytes: number;
  status: 'healthy' | 'warning' | 'critical';
}

async function computeStorageSummary(env: WorkerEnv): Promise<StorageSummary> {
  const hasR2 = Boolean(env.MEDIA_BUCKET);
  const quotaBytes = hasR2 ? R2_FREE_TIER_BYTES : D1_FREE_TIER_BYTES;

  const grouped = await env.DB.prepare(
    `SELECT asset_type, COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes
     FROM media_assets
     WHERE status = 'ready'
     GROUP BY asset_type`
  ).all<{ asset_type: string; cnt: number; bytes: number }>();

  let videoBytes = 0;
  let thumbnailBytes = 0;
  let bannerBytes = 0;
  let logoBytes = 0;
  let videoFileCount = 0;
  let thumbnailFileCount = 0;
  let bannerFileCount = 0;
  let logoFileCount = 0;

  for (const row of grouped.results) {
    const b = Number(row.bytes ?? 0);
    const c = Number(row.cnt ?? 0);
    if (row.asset_type === 'video') {
      videoBytes = b;
      videoFileCount = c;
    } else if (row.asset_type === 'thumbnail') {
      thumbnailBytes = b;
      thumbnailFileCount = c;
    } else if (row.asset_type === 'banner') {
      bannerBytes = b;
      bannerFileCount = c;
    } else if (row.asset_type === 'logo') {
      logoBytes = b;
      logoFileCount = c;
    }
  }

  const usedBytes = videoBytes + thumbnailBytes + bannerBytes + logoBytes;
  const availableBytes = Math.max(0, quotaBytes - usedBytes);
  const usagePercent = quotaBytes > 0 ? Math.min(100, Number(((usedBytes / quotaBytes) * 100).toFixed(2))) : 0;
  const status: StorageSummary['status'] =
    usagePercent >= 90 ? 'critical' : usagePercent >= 75 ? 'warning' : 'healthy';

  return {
    provider: hasR2 ? 'r2' : 'd1',
    providerLabel: hasR2
      ? 'Cloudflare R2 Object Storage'
      : 'Cloudflare D1 Chunked Storage (pom-pom-group-db)',
    quotaBytes,
    usedBytes,
    availableBytes,
    usagePercent,
    videoBytes,
    thumbnailBytes,
    bannerBytes,
    logoBytes,
    assetCount: videoFileCount + thumbnailFileCount + bannerFileCount + logoFileCount,
    videoFileCount,
    thumbnailFileCount,
    bannerFileCount,
    logoFileCount,
    chunkSizeBytes: MEDIA_CHUNK_SIZE_BYTES,
    maxVideoBytes: hasR2 ? MAX_VIDEO_FILE_BYTES : MAX_D1_VIDEO_FILE_BYTES,
    status,
  };
}

const SESSION_SLIDING_THRESHOLD_MS = 60 * 60 * 24 * 25 * 1000; // renew when < 25 days left

interface AuthenticatedSession {
  user: DbUserRow;
  rawToken: string;
  tokenHash: string;
  expiresAt: string;
  source: 'bearer' | 'cookie';
}

async function createSession(
  env: WorkerEnv,
  request: Request,
  userId: string
): Promise<{ rawToken: string; expiresAt: string }> {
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

  return { rawToken, expiresAt };
}

async function lookupSessionByToken(
  env: WorkerEnv,
  rawToken: string,
  source: 'bearer' | 'cookie'
): Promise<AuthenticatedSession | null> {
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

  return {
    user: row,
    rawToken,
    tokenHash,
    expiresAt: row.session_expires_at,
    source,
  };
}

async function maybeExtendSession(
  env: WorkerEnv,
  session: AuthenticatedSession,
  forceExtend = false
): Promise<{ expiresAt: string; extended: boolean }> {
  const remainingMs = new Date(session.expiresAt).getTime() - Date.now();
  if (!forceExtend && remainingMs > SESSION_SLIDING_THRESHOLD_MS) {
    return { expiresAt: session.expiresAt, extended: false };
  }
  const nextExpiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare(`UPDATE sessions SET expires_at = ? WHERE token_hash = ?`)
    .bind(nextExpiresAt, session.tokenHash)
    .run();
  return { expiresAt: nextExpiresAt, extended: true };
}

async function getAuthenticatedSession(
  env: WorkerEnv,
  request: Request
): Promise<AuthenticatedSession | null> {
  const bearer = parseBearerToken(request);
  const cookie = parseCookieToken(request);

  if (bearer) {
    const found = await lookupSessionByToken(env, bearer, 'bearer');
    if (found) return found;
  }
  if (cookie && cookie !== bearer) {
    const found = await lookupSessionByToken(env, cookie, 'cookie');
    if (found) return found;
  }
  return null;
}

async function getAuthenticatedUser(env: WorkerEnv, request: Request): Promise<DbUserRow | null> {
  const session = await getAuthenticatedSession(env, request);
  return session?.user ?? null;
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

    const { rawToken, expiresAt } = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload, sessionToken: rawToken, expiresAt },
      { status: 201, headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS, env) }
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

    const { rawToken, expiresAt } = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload, sessionToken: rawToken, expiresAt },
      { status: 201, headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS, env) }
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

      const { rawToken, expiresAt } = await createSession(env, request, adminRow.id);
      const userPayload = await toPublicUser(env, adminRow);
      return jsonResponse(
        { user: userPayload, sessionToken: rawToken, expiresAt },
        { headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS, env) }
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

    const { rawToken, expiresAt } = await createSession(env, request, row.id);
    const userPayload = await toPublicUser(env, row);
    return jsonResponse(
      { user: userPayload, sessionToken: rawToken, expiresAt },
      { headers: cors, setCookie: buildSessionCookie(request, rawToken, SESSION_TTL_SECONDS, env) }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTH: Current Session Check, Explicit Sliding Refresh & Logout
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/session' && method === 'GET') {
    const hasCookieToken = Boolean(parseCookieToken(request));
    const hasAnyToken = Boolean(extractAuthToken(request));
    const session = await getAuthenticatedSession(env, request);
    if (!session) {
      return jsonResponse(
        {
          user: null,
          code: hasAnyToken ? 'SESSION_EXPIRED' : 'AUTH_REQUIRED',
          error: hasAnyToken
            ? 'Your session has expired. Please sign in again.'
            : 'Authentication required.',
        },
        {
          status: 401,
          headers: cors,
          setCookie: hasCookieToken ? buildClearCookie(request, env) : undefined,
        }
      );
    }
    const { expiresAt } = await maybeExtendSession(env, session);
    const userPayload = await toPublicUser(env, session.user);
    // Always re-emit the cookie with the current request's SameSite policy so older cookies upgrade seamlessly
    return jsonResponse(
      { user: userPayload, sessionToken: session.rawToken, expiresAt },
      {
        headers: cors,
        setCookie: buildSessionCookie(request, session.rawToken, SESSION_TTL_SECONDS, env),
      }
    );
  }

  if (path === '/api/auth/refresh' && method === 'POST') {
    const hasCookieToken = Boolean(parseCookieToken(request));
    const hasAnyToken = Boolean(extractAuthToken(request));
    const session = await getAuthenticatedSession(env, request);
    if (!session) {
      return jsonResponse(
        {
          user: null,
          code: hasAnyToken ? 'SESSION_EXPIRED' : 'AUTH_REQUIRED',
          error: hasAnyToken
            ? 'Your session has expired. Please sign in again.'
            : 'Authentication required.',
        },
        {
          status: 401,
          headers: cors,
          setCookie: hasCookieToken ? buildClearCookie(request, env) : undefined,
        }
      );
    }
    const { expiresAt } = await maybeExtendSession(env, session, true);
    const userPayload = await toPublicUser(env, session.user);
    return jsonResponse(
      { user: userPayload, sessionToken: session.rawToken, expiresAt, refreshed: true },
      {
        headers: cors,
        setCookie: buildSessionCookie(request, session.rawToken, SESSION_TTL_SECONDS, env),
      }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const cookieToken = parseCookieToken(request);
    const bearerToken = parseBearerToken(request);
    const tokens = new Set<string>();
    if (cookieToken) tokens.add(cookieToken);
    if (bearerToken) tokens.add(bearerToken);
    for (const token of tokens) {
      const tokenHash = await hashSessionToken(token);
      await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    }
    return jsonResponse(
      { ok: true },
      { headers: cors, setCookie: buildClearCookie(request, env) }
    );
  }

  // ---------------------------------------------------------------------------
  // USER: Profile Update & Library Persistence
  // ---------------------------------------------------------------------------
  if (path === '/api/user/profile' && method === 'PATCH') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) return authFailedResponse(request, cors);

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
    if (!user) return authFailedResponse(request, cors);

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
    if (!user) return authFailedResponse(request, cors);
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
    if (!user) return authFailedResponse(request, cors);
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
    if (!user) return authFailedResponse(request, cors);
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
    if (!user) return authFailedResponse(request, cors);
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

  // ---------------------------------------------------------------------------
  // PUBLIC: Serve Stored Media (Images & Videos with HTTP Range Streaming)
  // ---------------------------------------------------------------------------
  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if (mediaMatch && (method === 'GET' || method === 'HEAD')) {
    const assetId = decodeURIComponent(mediaMatch[1]);
    const asset = await env.DB.prepare(
      `SELECT id, asset_type, file_name, mime_type, size_bytes, total_chunks, storage_backend, r2_key, status
       FROM media_assets WHERE id = ? AND status = 'ready' LIMIT 1`
    )
      .bind(assetId)
      .first<{
        id: string;
        asset_type: string;
        file_name: string;
        mime_type: string;
        size_bytes: number;
        total_chunks: number;
        storage_backend: 'd1' | 'r2';
        r2_key: string | null;
        status: string;
      }>();

    if (!asset) {
      return jsonResponse({ error: 'Media file not found.' }, { status: 404, headers: cors });
    }

    // Only allow safe video/image MIME types to render inline
    const isAllowedMime =
      ALLOWED_IMAGE_MIME_TYPES.has(asset.mime_type) || ALLOWED_VIDEO_MIME_TYPES.has(asset.mime_type);
    const contentType = isAllowedMime ? asset.mime_type : 'application/octet-stream';
    const cacheControl =
      asset.asset_type === 'video' ? 'private, max-age=3600' : 'public, max-age=86400';

    if (asset.storage_backend === 'r2' && asset.r2_key && env.MEDIA_BUCKET) {
      const range = parseByteRange(request.headers.get('Range'), asset.size_bytes);
      const obj = await env.MEDIA_BUCKET.get(
        asset.r2_key,
        range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined
      );
      if (!obj) {
        return jsonResponse({ error: 'Stored object not found.' }, { status: 404, headers: cors });
      }
      const headers = new Headers({
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
        ...cors,
      });
      if (range) {
        headers.set('Content-Range', `bytes ${range.start}-${range.end}/${asset.size_bytes}`);
        headers.set('Content-Length', String(range.end - range.start + 1));
        return new Response(method === 'HEAD' ? null : obj.body, { status: 206, headers });
      }
      headers.set('Content-Length', String(asset.size_bytes));
      return new Response(method === 'HEAD' ? null : obj.body, { status: 200, headers });
    }

    // D1 Chunked Storage streaming with byte-range slicing
    const totalSize = asset.size_bytes;
    const range = parseByteRange(request.headers.get('Range'), totalSize);
    const startByte = range ? range.start : 0;
    const endByte = range ? range.end : Math.max(0, totalSize - 1);
    const contentLength = totalSize === 0 ? 0 : endByte - startByte + 1;

    const headers = new Headers({
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
      'Content-Length': String(contentLength),
      ...cors,
    });
    if (range) {
      headers.set('Content-Range', `bytes ${startByte}-${endByte}/${totalSize}`);
    }
    if (method === 'HEAD' || totalSize === 0) {
      return new Response(null, { status: range ? 206 : 200, headers });
    }

    // Cap single D1 range response at ~8 MB to keep Worker memory low
    const firstChunkIdx = Math.floor(startByte / MEDIA_CHUNK_SIZE_BYTES);
    const lastChunkIdx = Math.floor(endByte / MEDIA_CHUNK_SIZE_BYTES);
    const maxChunkSpan = Math.min(lastChunkIdx, firstChunkIdx + 15);
    const effectiveEnd = Math.min(endByte, (maxChunkSpan + 1) * MEDIA_CHUNK_SIZE_BYTES - 1);

    const chunkRows = await env.DB.prepare(
      `SELECT chunk_index, data FROM media_chunks
       WHERE asset_id = ? AND chunk_index >= ? AND chunk_index <= ?
       ORDER BY chunk_index ASC`
    )
      .bind(asset.id, firstChunkIdx, maxChunkSpan)
      .all<{ chunk_index: number; data: unknown }>();

    if (chunkRows.results.length === 0) {
      return jsonResponse({ error: 'Stored media chunks missing.' }, { status: 404, headers: cors });
    }

    const joined = concatUint8Arrays(chunkRows.results.map((r) => toUint8Array(r.data)));
    const sliceOffset = startByte - firstChunkIdx * MEDIA_CHUNK_SIZE_BYTES;
    const sliceLen = effectiveEnd - startByte + 1;
    const sliced = joined.slice(sliceOffset, sliceOffset + sliceLen);

    const isPartial = Boolean(range) || effectiveEnd < totalSize - 1;
    headers.set('Content-Length', String(sliced.byteLength));
    if (isPartial) {
      headers.set('Content-Range', `bytes ${startByte}-${startByte + sliced.byteLength - 1}/${totalSize}`);
    }
    return new Response(sliced, { status: isPartial ? 206 : 200, headers });
  }

  // ---------------------------------------------------------------------------
  // PUBLIC: Safe Website Settings & Active Banners (never exposes secrets)
  // ---------------------------------------------------------------------------
  if (path === '/api/settings' && method === 'GET') {
    const [settingsRow, bannerRows] = await Promise.all([
      env.DB.prepare(`SELECT value_json FROM app_settings WHERE key = 'site_settings' LIMIT 1`).first<{
        value_json: string;
      }>(),
      env.DB.prepare(
        `SELECT id, title_en, title_bn, subtitle_en, subtitle_bn, image_asset_id, image_url, link_to, active, sort_order
         FROM site_banners WHERE active = 1 ORDER BY sort_order ASC, created_at DESC`
      ).all<{
        id: string;
        title_en: string;
        title_bn: string;
        subtitle_en: string;
        subtitle_bn: string;
        image_asset_id: string | null;
        image_url: string;
        link_to: string;
        active: number;
        sort_order: number;
      }>(),
    ]);
    let settings: Record<string, unknown> | null = null;
    if (settingsRow?.value_json) {
      try {
        settings = JSON.parse(settingsRow.value_json) as Record<string, unknown>;
      } catch {
        settings = null;
      }
    }
    const banners = bannerRows.results.map((b) => ({
      id: b.id,
      titleEn: b.title_en,
      titleBn: b.title_bn,
      subtitleEn: b.subtitle_en,
      subtitleBn: b.subtitle_bn,
      imageAssetId: b.image_asset_id ?? undefined,
      imageUrl: b.image_url,
      linkTo: b.link_to,
      active: b.active === 1,
      order: b.sort_order,
    }));
    return jsonResponse({ settings, banners }, { headers: cors });
  }

  // ---------------------------------------------------------------------------
  // PUBLIC: Approved Content Catalog & Honest View Counting (no raw ad URLs)
  // ---------------------------------------------------------------------------
  if (path === '/api/videos' && method === 'GET') {
    const categoryParam = (url.searchParams.get('category') ?? '').trim().toLowerCase();
    const hasSpecificCategory =
      categoryParam && categoryParam !== 'all' && categoryParam !== 'trending';
    const querySql = hasSpecificCategory
      ? categoryParam === 'premium'
        ? `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
                  v.thumbnail_url, v.banner_url, v.duration_sec, v.views, v.likes_count,
                  v.category_slug, v.access_type, v.price_bdt, v.age_restricted, v.status,
                  v.featured_hero, v.parts_count, v.assigned_ad_urls_json, v.creator_display_name,
                  v.content_type, v.created_at,
                  c.name AS creator_name, c.handle AS creator_handle
           FROM videos v
           LEFT JOIN creators c ON c.id = v.channel_id
           WHERE v.status = 'approved' AND (v.category_slug = 'premium' OR v.access_type = 'premium')
           ORDER BY v.featured_hero DESC, v.created_at DESC
           LIMIT 200`
        : `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
                  v.thumbnail_url, v.banner_url, v.duration_sec, v.views, v.likes_count,
                  v.category_slug, v.access_type, v.price_bdt, v.age_restricted, v.status,
                  v.featured_hero, v.parts_count, v.assigned_ad_urls_json, v.creator_display_name,
                  v.content_type, v.created_at,
                  c.name AS creator_name, c.handle AS creator_handle
           FROM videos v
           LEFT JOIN creators c ON c.id = v.channel_id
           WHERE v.status = 'approved' AND LOWER(v.category_slug) = ?
           ORDER BY v.featured_hero DESC, v.created_at DESC
           LIMIT 200`
      : categoryParam === 'trending'
        ? `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
                  v.thumbnail_url, v.banner_url, v.duration_sec, v.views, v.likes_count,
                  v.category_slug, v.access_type, v.price_bdt, v.age_restricted, v.status,
                  v.featured_hero, v.parts_count, v.assigned_ad_urls_json, v.creator_display_name,
                  v.content_type, v.created_at,
                  c.name AS creator_name, c.handle AS creator_handle
           FROM videos v
           LEFT JOIN creators c ON c.id = v.channel_id
           WHERE v.status = 'approved'
           ORDER BY v.views DESC, v.created_at DESC
           LIMIT 200`
        : `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
                  v.thumbnail_url, v.banner_url, v.duration_sec, v.views, v.likes_count,
                  v.category_slug, v.access_type, v.price_bdt, v.age_restricted, v.status,
                  v.featured_hero, v.parts_count, v.assigned_ad_urls_json, v.creator_display_name,
                  v.content_type, v.created_at,
                  c.name AS creator_name, c.handle AS creator_handle
           FROM videos v
           LEFT JOIN creators c ON c.id = v.channel_id
           WHERE v.status = 'approved'
           ORDER BY v.featured_hero DESC, v.created_at DESC
           LIMIT 200`;

    const stmt =
      hasSpecificCategory && categoryParam !== 'premium'
        ? env.DB.prepare(querySql).bind(categoryParam)
        : env.DB.prepare(querySql);

    const rows = await stmt.all<{
      id: string;
      channel_id: string;
      title_en: string;
      title_bn: string;
      description_en: string;
      description_bn: string;
      thumbnail_url: string | null;
      banner_url: string | null;
      duration_sec: number;
      views: number;
      likes_count: number;
      category_slug: string;
      access_type: string;
      price_bdt: number | null;
      age_restricted: number;
      status: string;
      featured_hero: number;
      parts_count: number;
      assigned_ad_urls_json: string | null;
      creator_display_name: string | null;
      content_type: string | null;
      created_at: string;
      creator_name: string | null;
      creator_handle: string | null;
    }>();

    const videos = rows.results.map((r) => {
      let assignedAdsCount = ADS_PER_VIDEO;
      try {
        const parsed = JSON.parse(r.assigned_ad_urls_json || '[]');
        if (Array.isArray(parsed) && parsed.length > 0) assignedAdsCount = parsed.length;
      } catch {
        assignedAdsCount = ADS_PER_VIDEO;
      }
      return {
        id: r.id,
        channelId: r.channel_id,
        creatorName: (r.creator_display_name ?? '').trim() || r.creator_name || 'POM POM GROUP',
        creatorHandle: r.creator_handle ?? '@pompomgroup',
        titleEn: r.title_en,
        titleBn: r.title_bn || r.title_en,
        descriptionEn: r.description_en || '',
        descriptionBn: r.description_bn || r.description_en || '',
        thumbnailUrl: r.thumbnail_url ?? r.banner_url ?? undefined,
        bannerUrl: r.banner_url ?? r.thumbnail_url ?? undefined,
        durationSec: Number(r.duration_sec ?? 0),
        views: Number(r.views ?? 0),
        likes: Number(r.likes_count ?? 0),
        categorySlug: r.category_slug || 'entertainment',
        accessType:
          r.access_type === 'premium' || r.access_type === 'free' ? r.access_type : 'ad_gated',
        priceBdt: r.price_bdt ?? undefined,
        ageRestricted: r.age_restricted === 1,
        status: r.status,
        featuredHero: r.featured_hero === 1,
        partsCount: Number(r.parts_count ?? 0),
        assignedAdsCount,
        contentType: r.content_type === 'video' ? 'video' : 'image_post',
        uploadDate: (r.created_at ?? '').slice(0, 10),
        createdAt: r.created_at ?? new Date().toISOString(),
      };
    });

    return jsonResponse({ videos }, { headers: cors });
  }

  // Track real content view for an approved post
  const videoViewMatch = path.match(/^\/api\/videos\/([^/]+)\/view$/);
  if (videoViewMatch && method === 'POST') {
    const videoId = decodeURIComponent(videoViewMatch[1]);
    const row = await env.DB.prepare(
      `SELECT id, views FROM videos WHERE id = ? AND status = 'approved' LIMIT 1`
    )
      .bind(videoId)
      .first<{ id: string; views: number }>();
    if (!row) {
      return jsonResponse({ error: 'Post not found.' }, { status: 404, headers: cors });
    }
    await env.DB.prepare(`UPDATE videos SET views = views + 1 WHERE id = ?`).bind(row.id).run();
    return jsonResponse({ ok: true, id: row.id, views: Number(row.views ?? 0) + 1 }, { headers: cors });
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATED: Image-Only Chunked Upload for Creators & Admins
  // (Admins may also upload via /api/admin/media/*)
  // ---------------------------------------------------------------------------
  if (path === '/api/media/init' && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);
    if (!isAdminUser && user.can_upload === 0) {
      return jsonResponse(
        { error: 'Upload permission is currently disabled for your account.' },
        { status: 403, headers: cors }
      );
    }

    const body = await readJsonBody<{
      assetType?: 'video' | 'thumbnail' | 'banner' | 'logo';
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
    }>(request);

    const assetType = body?.assetType ?? 'thumbnail';
    if (assetType !== 'thumbnail' && assetType !== 'banner' && assetType !== 'logo') {
      return jsonResponse(
        { error: 'Only single image uploads (JPG, PNG, WebP) are allowed.' },
        { status: 400, headers: cors }
      );
    }

    const fileName = sanitizeFileName(body?.fileName ?? 'image.jpg');
    const mimeType = (body?.mimeType ?? '').trim().toLowerCase();
    const sizeBytes = Math.floor(Number(body?.sizeBytes ?? 0));

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return jsonResponse(
        { error: 'Unsupported image format. Please upload JPG, PNG, or WebP.' },
        { status: 400, headers: cors }
      );
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      return jsonResponse({ error: 'File size must be greater than zero.' }, { status: 400, headers: cors });
    }
    if (sizeBytes > MAX_IMAGE_FILE_BYTES) {
      return jsonResponse({ error: 'Image file exceeds the 10 MB limit.' }, { status: 413, headers: cors });
    }

    const storageSummary = await computeStorageSummary(env);
    if (sizeBytes > storageSummary.availableBytes) {
      return jsonResponse(
        { error: 'Not enough available storage for this image.' },
        { status: 507, headers: cors }
      );
    }

    const hasR2 = Boolean(env.MEDIA_BUCKET);
    const assetId = generateId('img');
    const totalChunks = Math.max(1, Math.ceil(sizeBytes / MEDIA_CHUNK_SIZE_BYTES));
    const storageBackend = hasR2 ? 'r2' : 'd1';
    const r2Key = hasR2 ? `${assetType}s/${assetId}-${fileName}` : null;

    await env.DB.prepare(
      `INSERT INTO media_assets (
         id, owner_user_id, asset_type, file_name, mime_type, size_bytes,
         total_chunks, uploaded_chunks, storage_backend, r2_key, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'uploading')`
    )
      .bind(
        assetId,
        user.id,
        assetType,
        fileName,
        mimeType,
        sizeBytes,
        totalChunks,
        storageBackend,
        r2Key
      )
      .run();

    return jsonResponse(
      {
        assetId,
        chunkSizeBytes: MEDIA_CHUNK_SIZE_BYTES,
        totalChunks,
        storageBackend,
        url: `/api/media/${encodeURIComponent(assetId)}`,
      },
      { status: 201, headers: cors }
    );
  }

  const userMediaChunkMatch = path.match(/^\/api\/media\/([^/]+)\/chunk\/(\d+)$/);
  if (userMediaChunkMatch && method === 'PUT') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const assetId = decodeURIComponent(userMediaChunkMatch[1]);
    const chunkIndex = Number(userMediaChunkMatch[2]);
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);

    const asset = await env.DB.prepare(
      `SELECT id, owner_user_id, total_chunks, storage_backend, r2_key, status FROM media_assets WHERE id = ? LIMIT 1`
    )
      .bind(assetId)
      .first<{
        id: string;
        owner_user_id: string | null;
        total_chunks: number;
        storage_backend: 'd1' | 'r2';
        r2_key: string | null;
        status: string;
      }>();

    if (!asset) {
      return jsonResponse({ error: 'Upload session not found.' }, { status: 404, headers: cors });
    }
    if (!isAdminUser && asset.owner_user_id !== user.id) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }
    if (asset.status !== 'uploading') {
      return jsonResponse({ error: 'Upload session is already finalized.' }, { status: 409, headers: cors });
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= asset.total_chunks) {
      return jsonResponse({ error: 'Invalid chunk index.' }, { status: 400, headers: cors });
    }

    const rawBuf = await request.arrayBuffer();
    if (rawBuf.byteLength === 0 || rawBuf.byteLength > MEDIA_CHUNK_SIZE_BYTES + 4096) {
      return jsonResponse({ error: 'Invalid chunk size.' }, { status: 400, headers: cors });
    }

    await env.DB.prepare(
      `INSERT INTO media_chunks (asset_id, chunk_index, data, size_bytes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(asset_id, chunk_index) DO UPDATE SET data = excluded.data, size_bytes = excluded.size_bytes`
    )
      .bind(assetId, chunkIndex, rawBuf, rawBuf.byteLength)
      .run();

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM media_chunks WHERE asset_id = ?`
    )
      .bind(assetId)
      .first<{ cnt: number }>();

    const uploadedChunks = Number(countRow?.cnt ?? 0);
    await env.DB.prepare(`UPDATE media_assets SET uploaded_chunks = ? WHERE id = ?`)
      .bind(uploadedChunks, assetId)
      .run();

    return jsonResponse(
      { ok: true, assetId, chunkIndex, uploadedChunks, totalChunks: asset.total_chunks },
      { headers: cors }
    );
  }

  const userMediaCompleteMatch = path.match(/^\/api\/media\/([^/]+)\/complete$/);
  if (userMediaCompleteMatch && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const assetId = decodeURIComponent(userMediaCompleteMatch[1]);
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);

    const asset = await env.DB.prepare(
      `SELECT id, owner_user_id, asset_type, file_name, mime_type, size_bytes, total_chunks, storage_backend, r2_key, status
       FROM media_assets WHERE id = ? LIMIT 1`
    )
      .bind(assetId)
      .first<{
        id: string;
        owner_user_id: string | null;
        asset_type: string;
        file_name: string;
        mime_type: string;
        size_bytes: number;
        total_chunks: number;
        storage_backend: 'd1' | 'r2';
        r2_key: string | null;
        status: string;
      }>();

    if (!asset) {
      return jsonResponse({ error: 'Upload session not found.' }, { status: 404, headers: cors });
    }
    if (!isAdminUser && asset.owner_user_id !== user.id) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }
    if (asset.status === 'ready') {
      return jsonResponse(
        {
          asset: {
            id: asset.id,
            assetType: asset.asset_type,
            fileName: asset.file_name,
            mimeType: asset.mime_type,
            sizeBytes: Number(asset.size_bytes ?? 0),
            storageBackend: asset.storage_backend,
            url: `/api/media/${encodeURIComponent(asset.id)}`,
          },
        },
        { headers: cors }
      );
    }

    const chunksStats = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes FROM media_chunks WHERE asset_id = ?`
    )
      .bind(assetId)
      .first<{ cnt: number; bytes: number }>();

    const chunkCount = Number(chunksStats?.cnt ?? 0);
    const actualBytes = Number(chunksStats?.bytes ?? 0);
    if (chunkCount < asset.total_chunks) {
      return jsonResponse(
        { error: `Upload incomplete (${chunkCount}/${asset.total_chunks} chunks received).` },
        { status: 400, headers: cors }
      );
    }

    let finalBackend: 'd1' | 'r2' = asset.storage_backend;
    if (asset.storage_backend === 'r2' && asset.r2_key && env.MEDIA_BUCKET) {
      const allChunks = await env.DB.prepare(
        `SELECT data FROM media_chunks WHERE asset_id = ? ORDER BY chunk_index ASC`
      )
        .bind(assetId)
        .all<{ data: unknown }>();
      const assembled = concatUint8Arrays(allChunks.results.map((r) => toUint8Array(r.data)));
      await env.MEDIA_BUCKET.put(asset.r2_key, assembled, {
        httpMetadata: { contentType: asset.mime_type },
      });
      await env.DB.prepare(`DELETE FROM media_chunks WHERE asset_id = ?`).bind(assetId).run();
      finalBackend = 'r2';
    } else {
      finalBackend = 'd1';
    }

    await env.DB.prepare(
      `UPDATE media_assets SET status = 'ready', size_bytes = ?, uploaded_chunks = ?, storage_backend = ? WHERE id = ?`
    )
      .bind(actualBytes, chunkCount, finalBackend, assetId)
      .run();

    return jsonResponse(
      {
        asset: {
          id: asset.id,
          assetType: asset.asset_type,
          fileName: asset.file_name,
          mimeType: asset.mime_type,
          sizeBytes: actualBytes,
          storageBackend: finalBackend,
          url: `/api/media/${encodeURIComponent(asset.id)}`,
        },
      },
      { headers: cors }
    );
  }

  // Public video parts list (only for approved videos, or owner/admin)
  const videoPartsMatch = path.match(/^\/api\/videos\/([^/]+)\/parts$/);
  if (videoPartsMatch && method === 'GET') {
    const videoId = decodeURIComponent(videoPartsMatch[1]);
    const videoRow = await env.DB.prepare(
      `SELECT id, status, channel_id FROM videos WHERE id = ? LIMIT 1`
    )
      .bind(videoId)
      .first<{ id: string; status: string; channel_id: string }>();

    if (!videoRow) {
      return jsonResponse({ videoId, parts: [] }, { headers: cors });
    }
    if (videoRow.status !== 'approved') {
      const user = await getAuthenticatedUser(env, request);
      const isPrivileged = user && user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);
      if (!isPrivileged) {
        return jsonResponse({ videoId, parts: [] }, { headers: cors });
      }
    }
    const rows = await env.DB.prepare(
      `SELECT id, part_number, title, media_asset_id, file_name, size_bytes, mime_type, duration_sec
       FROM video_parts WHERE video_id = ? ORDER BY part_number ASC`
    )
      .bind(videoId)
      .all<{
        id: string;
        part_number: number;
        title: string;
        media_asset_id: string;
        file_name: string;
        size_bytes: number;
        mime_type: string;
        duration_sec: number;
      }>();

    return jsonResponse(
      {
        videoId,
        parts: rows.results.map((r) => ({
          id: r.id,
          partNumber: r.part_number,
          title: r.title,
          mediaAssetId: r.media_asset_id,
          streamUrl: `/api/media/${encodeURIComponent(r.media_asset_id)}`,
          fileName: r.file_name,
          sizeBytes: r.size_bytes,
          mimeType: r.mime_type,
          durationSec: r.duration_sec,
        })),
      },
      { headers: cors }
    );
  }

  // Video Upload (automatically assigns 5 unique random ads from the 11-URL pool)
  if (path === '/api/videos' && method === 'POST') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);
    if (!isAdminUser && user.can_upload === 0) {
      return jsonResponse(
        { error: 'Upload permission is currently disabled for your account.' },
        { status: 403, headers: cors }
      );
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
      featuredHero?: boolean;
      publishStatus?: 'approved' | 'pending';
      creatorName?: string;
      contentType?: 'image_post' | 'video';
      thumbnailAssetId?: string;
      thumbnailUrl?: string;
      bannerAssetId?: string;
      bannerUrl?: string;
      parts?: Array<{
        partNumber?: number;
        title?: string;
        mediaAssetId?: string;
        fileName?: string;
        sizeBytes?: number;
        mimeType?: string;
        durationSec?: number;
      }>;
    }>(request);

    const titleEn = (body?.titleEn ?? '').trim();
    if (!titleEn) {
      return jsonResponse({ error: 'Post title is required.' }, { status: 400, headers: cors });
    }

    // Ensure uploader has a creator channel row so foreign keys succeed cleanly
    let channelId = (body?.channelId ?? '').trim();
    const existingChannel = channelId
      ? await env.DB.prepare(
          `SELECT id, name, owner_user_id FROM creators WHERE id = ? LIMIT 1`
        )
          .bind(channelId)
          .first<{ id: string; name: string; owner_user_id: string }>()
      : await env.DB.prepare(
          `SELECT id, name, owner_user_id FROM creators WHERE owner_user_id = ? LIMIT 1`
        )
          .bind(user.id)
          .first<{ id: string; name: string; owner_user_id: string }>();

    if (existingChannel && !isAdminUser && existingChannel.owner_user_id !== user.id) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }

    const customCreatorName = (body?.creatorName ?? '').trim().slice(0, 100);
    let resolvedCreatorName = customCreatorName || user.full_name;

    if (existingChannel) {
      channelId = existingChannel.id;
      if (!customCreatorName) {
        resolvedCreatorName = existingChannel.name;
      }
    } else {
      channelId = generateId('ch');
      const handleBase = user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'creator';
      await env.DB.prepare(
        `INSERT INTO creators (id, owner_user_id, name, handle, status, verified, consent_declared)
         VALUES (?, ?, ?, ?, 'active', ?, ?)`
      )
        .bind(
          channelId,
          user.id,
          resolvedCreatorName,
          `@${handleBase}_${channelId.slice(-4)}`,
          isAdminUser ? 1 : 0,
          body?.consentDeclared ? 1 : 0
        )
        .run();
    }

    // Resolve uploaded thumbnail/banner assets strictly to internal /api/media/:id URLs
    let thumbnailAssetId: string | null = null;
    let thumbnailUrl: string | null = null;
    if (body?.thumbnailAssetId) {
      const thumbAsset = await env.DB.prepare(
        `SELECT id, owner_user_id, asset_type, status FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(body.thumbnailAssetId)
        .first<{ id: string; owner_user_id: string | null; asset_type: string; status: string }>();
      if (!thumbAsset || thumbAsset.status !== 'ready') {
        return jsonResponse(
          { error: 'Uploaded image was not found or did not finish uploading. Please upload the image again.' },
          { status: 400, headers: cors }
        );
      }
      if (!isAdminUser && thumbAsset.owner_user_id && thumbAsset.owner_user_id !== user.id) {
        return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
      }
      thumbnailAssetId = thumbAsset.id;
      thumbnailUrl = `/api/media/${encodeURIComponent(thumbAsset.id)}`;

      // Prevent duplicate post creation from double-submits or retries reusing the same uploaded asset
      const dupByAsset = await env.DB.prepare(
        `SELECT v.id, v.channel_id, v.title_en, v.status, v.category_slug, v.thumbnail_url, v.banner_url,
                v.creator_display_name, v.assigned_ad_urls_json, v.content_type, v.created_at
         FROM videos v
         INNER JOIN creators c ON c.id = v.channel_id
         WHERE v.thumbnail_asset_id = ? AND c.owner_user_id = ?
         LIMIT 1`
      )
        .bind(thumbnailAssetId, user.id)
        .first<{
          id: string;
          channel_id: string;
          title_en: string;
          status: string;
          category_slug: string;
          thumbnail_url: string | null;
          banner_url: string | null;
          creator_display_name: string | null;
          assigned_ad_urls_json: string | null;
          content_type: string | null;
          created_at: string;
        }>();
      if (dupByAsset) {
        return jsonResponse(
          {
            error: 'This image has already been published as a post. Please select a new image to create another post.',
            code: 'DUPLICATE_POST',
            existingPostId: dupByAsset.id,
          },
          { status: 409, headers: cors }
        );
      }
    } else if (body?.thumbnailUrl && isSafeRelativeOrHttpUrl(body.thumbnailUrl)) {
      thumbnailUrl = body.thumbnailUrl.trim();
    }

    let bannerAssetId: string | null = null;
    let bannerUrl: string | null = null;
    if (body?.bannerAssetId) {
      const bAsset = await env.DB.prepare(
        `SELECT id, owner_user_id, status FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(body.bannerAssetId)
        .first<{ id: string; owner_user_id: string | null; status: string }>();
      if (!bAsset || bAsset.status !== 'ready') {
        return jsonResponse(
          { error: 'Uploaded banner image was not found or is incomplete.' },
          { status: 400, headers: cors }
        );
      }
      if (!isAdminUser && bAsset.owner_user_id && bAsset.owner_user_id !== user.id) {
        return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
      }
      bannerAssetId = bAsset.id;
      bannerUrl = `/api/media/${encodeURIComponent(bAsset.id)}`;
    } else if (body?.bannerUrl && isSafeRelativeOrHttpUrl(body.bannerUrl)) {
      bannerUrl = body.bannerUrl.trim();
    }
    if (!bannerUrl && thumbnailUrl) {
      bannerUrl = thumbnailUrl;
      bannerAssetId = thumbnailAssetId;
    }

    // Validate optional uploaded parts (kept for backward compatibility; image posts omit parts)
    const rawParts = Array.isArray(body?.parts) ? body.parts.slice(0, 10) : [];
    const verifiedParts: Array<{
      partNumber: number;
      title: string;
      mediaAssetId: string;
      fileName: string;
      sizeBytes: number;
      mimeType: string;
      durationSec: number;
    }> = [];
    for (let i = 0; i < rawParts.length; i++) {
      const p = rawParts[i];
      if (!p?.mediaAssetId) continue;
      const asset = await env.DB.prepare(
        `SELECT id, file_name, size_bytes, mime_type FROM media_assets
         WHERE id = ? AND asset_type = 'video' AND status = 'ready' LIMIT 1`
      )
        .bind(p.mediaAssetId)
        .first<{ id: string; file_name: string; size_bytes: number; mime_type: string }>();
      if (!asset) {
        return jsonResponse(
          { error: `Uploaded file for Part ${i + 1} was not found or is incomplete.` },
          { status: 400, headers: cors }
        );
      }
      verifiedParts.push({
        partNumber: i + 1,
        title: (p.title ?? `Part ${i + 1}`).trim().slice(0, 120) || `Part ${i + 1}`,
        mediaAssetId: asset.id,
        fileName: asset.file_name,
        sizeBytes: asset.size_bytes,
        mimeType: asset.mime_type,
        durationSec: Math.max(0, Number(p.durationSec ?? 0) || 0),
      });
    }

    // Always ignore any client-provided ad list and pick 5 random unique URLs server-side
    const assignedAdUrls = pickRandomUniqueAdUrls(ADS_PER_VIDEO);
    const videoId = body?.id && /^[a-zA-Z0-9_-]{3,64}$/.test(body.id) ? body.id : generateId('vid');
    const accessType =
      body?.accessType === 'premium' || body?.accessType === 'free' ? body.accessType : 'ad_gated';
    // Instant Public Publishing: authenticated creators publish immediately as 'approved' (public)
    // unless they explicitly save as a Draft ('pending').
    const finalStatus = body?.publishStatus === 'pending' ? 'pending' : 'approved';
    const contentType =
      body?.contentType === 'video' || verifiedParts.length > 0 ? 'video' : 'image_post';
    const totalDuration =
      Number(body?.durationSec ?? 0) ||
      verifiedParts.reduce((sum, p) => sum + p.durationSec, 0) ||
      0;

    await env.DB.prepare(
      `INSERT INTO videos (
         id, channel_id, title_en, title_bn, description_en, description_bn,
         thumbnail_url, banner_url, thumbnail_asset_id, banner_asset_id,
         duration_sec, category_slug, access_type, price_bdt, age_restricted,
         ad_group_id, assigned_ad_urls_json, status, consent_declared, featured_hero, parts_count,
         creator_display_name, content_type
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grp-standard', ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        videoId,
        channelId,
        titleEn.slice(0, 160),
        (body?.titleBn ?? titleEn).trim().slice(0, 160),
        (body?.descriptionEn ?? '').trim().slice(0, 2000),
        (body?.descriptionBn ?? body?.descriptionEn ?? '').trim().slice(0, 2000),
        thumbnailUrl,
        bannerUrl,
        thumbnailAssetId,
        bannerAssetId,
        Math.max(0, totalDuration),
        (body?.categorySlug ?? 'entertainment').trim().slice(0, 60),
        accessType,
        accessType === 'premium' ? Math.max(0, Number(body?.priceBdt ?? 299) || 299) : null,
        body?.ageRestricted ? 1 : 0,
        JSON.stringify(assignedAdUrls),
        finalStatus,
        body?.consentDeclared ? 1 : 0,
        isAdminUser && body?.featuredHero ? 1 : 0,
        verifiedParts.length,
        resolvedCreatorName,
        contentType
      )
      .run();

    for (const part of verifiedParts) {
      await env.DB.prepare(
        `INSERT INTO video_parts (
           id, video_id, part_number, title, media_asset_id, file_name, size_bytes, mime_type, duration_sec
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          generateId('prt'),
          videoId,
          part.partNumber,
          part.title,
          part.mediaAssetId,
          part.fileName,
          part.sizeBytes,
          part.mimeType,
          part.durationSec
        )
        .run();
    }

    return jsonResponse(
      {
        video: {
          id: videoId,
          channelId,
          creatorName: resolvedCreatorName,
          titleEn,
          titleBn: (body?.titleBn ?? titleEn).trim(),
          descriptionEn: (body?.descriptionEn ?? '').trim(),
          descriptionBn: (body?.descriptionBn ?? body?.descriptionEn ?? '').trim(),
          categorySlug: (body?.categorySlug ?? 'entertainment').trim(),
          thumbnailUrl: thumbnailUrl ?? undefined,
          bannerUrl: bannerUrl ?? undefined,
          accessType,
          priceBdt: accessType === 'premium' ? Math.max(0, Number(body?.priceBdt ?? 299) || 299) : undefined,
          status: finalStatus,
          contentType,
          views: 0,
          likes: 0,
          partsCount: verifiedParts.length,
          assignedAdUrls,
          assignedAdsCount: assignedAdUrls.length,
          uploadDate: new Date().toISOString().slice(0, 10),
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201, headers: cors }
    );
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATED: Creator My Posts (list, edit own post, delete own post)
  // ---------------------------------------------------------------------------
  if (path === '/api/creator/posts' && method === 'GET') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const rows = await env.DB.prepare(
      `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
              v.thumbnail_url, v.banner_url, v.thumbnail_asset_id, v.duration_sec, v.views,
              v.likes_count, v.category_slug, v.access_type, v.price_bdt, v.age_restricted,
              v.status, v.content_type, v.creator_display_name, v.created_at,
              c.name AS creator_name, c.handle AS creator_handle
       FROM videos v
       INNER JOIN creators c ON c.id = v.channel_id
       WHERE c.owner_user_id = ?
       ORDER BY v.created_at DESC
       LIMIT 200`
    )
      .bind(user.id)
      .all<{
        id: string;
        channel_id: string;
        title_en: string;
        title_bn: string;
        description_en: string;
        description_bn: string;
        thumbnail_url: string | null;
        banner_url: string | null;
        thumbnail_asset_id: string | null;
        duration_sec: number;
        views: number;
        likes_count: number;
        category_slug: string;
        access_type: string;
        price_bdt: number | null;
        age_restricted: number;
        status: string;
        content_type: string | null;
        creator_display_name: string | null;
        created_at: string;
        creator_name: string | null;
        creator_handle: string | null;
      }>();

    return jsonResponse(
      {
        posts: rows.results.map((r) => ({
          id: r.id,
          channelId: r.channel_id,
          creatorName: (r.creator_display_name ?? '').trim() || r.creator_name || user.full_name,
          creatorHandle: r.creator_handle ?? '@creator',
          titleEn: r.title_en,
          titleBn: r.title_bn || r.title_en,
          descriptionEn: r.description_en || '',
          descriptionBn: r.description_bn || r.description_en || '',
          thumbnailUrl: r.thumbnail_url ?? r.banner_url ?? undefined,
          bannerUrl: r.banner_url ?? r.thumbnail_url ?? undefined,
          thumbnailAssetId: r.thumbnail_asset_id ?? undefined,
          categorySlug: r.category_slug || 'entertainment',
          accessType:
            r.access_type === 'premium' || r.access_type === 'free' ? r.access_type : 'ad_gated',
          priceBdt: r.price_bdt ?? undefined,
          ageRestricted: r.age_restricted === 1,
          status: r.status,
          views: Number(r.views ?? 0),
          likes: Number(r.likes_count ?? 0),
          contentType: r.content_type === 'video' ? 'video' : 'image_post',
          uploadDate: (r.created_at ?? '').slice(0, 10),
          createdAt: r.created_at ?? new Date().toISOString(),
        })),
      },
      { headers: cors }
    );
  }

  const creatorPostMatch = path.match(/^\/api\/creator\/posts\/([^/]+)$/);
  if (creatorPostMatch && method === 'PATCH') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const postId = decodeURIComponent(creatorPostMatch[1]);
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);

    const existing = await env.DB.prepare(
      `SELECT v.id, v.status, c.owner_user_id
       FROM videos v
       INNER JOIN creators c ON c.id = v.channel_id
       WHERE v.id = ? LIMIT 1`
    )
      .bind(postId)
      .first<{ id: string; status: string; owner_user_id: string }>();

    if (!existing) {
      return jsonResponse({ error: 'Post not found.' }, { status: 404, headers: cors });
    }
    if (!isAdminUser && existing.owner_user_id !== user.id) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }

    const body = await readJsonBody<{
      titleEn?: string;
      titleBn?: string;
      descriptionEn?: string;
      descriptionBn?: string;
      creatorName?: string;
      categorySlug?: string;
      accessType?: 'free' | 'ad_gated' | 'premium';
      priceBdt?: number;
      publishStatus?: 'approved' | 'pending';
      thumbnailAssetId?: string;
    }>(request);

    const updates: string[] = [];
    const values: unknown[] = [];

    if (typeof body?.titleEn === 'string' && body.titleEn.trim()) {
      updates.push('title_en = ?');
      values.push(body.titleEn.trim().slice(0, 160));
    }
    if (typeof body?.titleBn === 'string') {
      updates.push('title_bn = ?');
      values.push(body.titleBn.trim().slice(0, 160));
    }
    if (typeof body?.descriptionEn === 'string') {
      updates.push('description_en = ?');
      values.push(body.descriptionEn.trim().slice(0, 2000));
    }
    if (typeof body?.descriptionBn === 'string') {
      updates.push('description_bn = ?');
      values.push(body.descriptionBn.trim().slice(0, 2000));
    }
    if (typeof body?.creatorName === 'string' && body.creatorName.trim()) {
      updates.push('creator_display_name = ?');
      values.push(body.creatorName.trim().slice(0, 100));
    }
    if (typeof body?.categorySlug === 'string' && body.categorySlug.trim()) {
      updates.push('category_slug = ?');
      values.push(body.categorySlug.trim().slice(0, 60));
    }
    if (
      body?.accessType === 'free' ||
      body?.accessType === 'ad_gated' ||
      body?.accessType === 'premium'
    ) {
      updates.push('access_type = ?');
      values.push(body.accessType);
      updates.push('price_bdt = ?');
      values.push(
        body.accessType === 'premium' ? Math.max(0, Number(body?.priceBdt ?? 299) || 299) : null
      );
    }
    // Creators can publish their own Drafts or switch Published -> Draft,
    // but cannot unhide a post that an administrator explicitly rejected/removed.
    if (body?.publishStatus === 'approved' || body?.publishStatus === 'pending') {
      if (isAdminUser || (existing.status !== 'rejected' && existing.status !== 'removed')) {
        updates.push('status = ?');
        values.push(body.publishStatus);
      } else {
        return jsonResponse(
          { error: 'This post was hidden by an administrator and cannot be republished directly.' },
          { status: 403, headers: cors }
        );
      }
    }
    if (body?.thumbnailAssetId) {
      const thumbAsset = await env.DB.prepare(
        `SELECT id, owner_user_id, status FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(body.thumbnailAssetId)
        .first<{ id: string; owner_user_id: string | null; status: string }>();
      if (!thumbAsset || thumbAsset.status !== 'ready') {
        return jsonResponse(
          { error: 'Replacement image was not found or is incomplete.' },
          { status: 400, headers: cors }
        );
      }
      if (!isAdminUser && thumbAsset.owner_user_id && thumbAsset.owner_user_id !== user.id) {
        return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
      }
      updates.push('thumbnail_asset_id = ?');
      values.push(thumbAsset.id);
      updates.push('thumbnail_url = ?');
      values.push(`/api/media/${encodeURIComponent(thumbAsset.id)}`);
      updates.push('banner_asset_id = ?');
      values.push(thumbAsset.id);
      updates.push('banner_url = ?');
      values.push(`/api/media/${encodeURIComponent(thumbAsset.id)}`);
    }

    if (updates.length > 0) {
      values.push(postId);
      await env.DB.prepare(`UPDATE videos SET ${updates.join(', ')} WHERE id = ?`)
        .bind(...values)
        .run();
    }

    return jsonResponse({ ok: true, id: postId }, { headers: cors });
  }

  if (creatorPostMatch && method === 'DELETE') {
    const user = await getAuthenticatedUser(env, request);
    if (!user) {
      return authFailedResponse(request, cors);
    }
    const postId = decodeURIComponent(creatorPostMatch[1]);
    const isAdminUser = user.role === 'admin' && isAuthorizedAdminEmail(env, user.email);

    const existing = await env.DB.prepare(
      `SELECT v.id, c.owner_user_id
       FROM videos v
       INNER JOIN creators c ON c.id = v.channel_id
       WHERE v.id = ? LIMIT 1`
    )
      .bind(postId)
      .first<{ id: string; owner_user_id: string }>();

    if (!existing) {
      return jsonResponse({ error: 'Post not found.' }, { status: 404, headers: cors });
    }
    if (!isAdminUser && existing.owner_user_id !== user.id) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }

    await env.DB.prepare(`DELETE FROM video_parts WHERE video_id = ?`).bind(postId).run();
    await env.DB.prepare(`DELETE FROM videos WHERE id = ?`).bind(postId).run();
    return jsonResponse({ ok: true, id: postId }, { headers: cors });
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

  // Record start timestamp of a 5-second advertisement countdown step (server abuse check)
  if (path === '/api/ad-unlock/step/start' && method === 'POST') {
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

    if (!videoId || !adId || !Number.isInteger(stepOrder) || stepOrder < 1 || stepOrder > ADS_PER_VIDEO) {
      return jsonResponse({ ok: false, error: 'Invalid ad step start request.' }, { status: 400, headers: cors });
    }

    const adRow = await env.DB.prepare(
      `SELECT id, group_id, countdown_seconds, enabled FROM advertisements WHERE id = ? OR target_url = ? LIMIT 1`
    )
      .bind(adId, adUrl)
      .first<{ id: string; group_id: string; countdown_seconds: number; enabled: number }>();

    if (!adRow && !PLATFORM_AD_URLS.includes(adUrl)) {
      return jsonResponse({ ok: false, error: 'Advertisement slot is not configured.' }, { status: 400, headers: cors });
    }
    if (adRow && adRow.enabled !== 1) {
      return jsonResponse({ ok: false, error: 'Advertisement slot is disabled.' }, { status: 400, headers: cors });
    }

    const startedAt = new Date().toISOString();
    const effectiveAdId = adRow?.id ?? adId;

    if (user) {
      const videoExists = await env.DB.prepare(`SELECT id FROM videos WHERE id = ? LIMIT 1`)
        .bind(videoId)
        .first<{ id: string }>();
      if (videoExists) {
        const unlockRow = await env.DB.prepare(
          `SELECT id FROM video_unlocks WHERE user_id = ? AND video_id = ? ORDER BY created_at DESC LIMIT 1`
        )
          .bind(user.id, videoId)
          .first<{ id: string }>();
        if (unlockRow) {
          await env.DB.prepare(
            `UPDATE video_unlocks SET pending_step_ad_id = ?, pending_step_started_at = ? WHERE id = ?`
          )
            .bind(effectiveAdId, startedAt, unlockRow.id)
            .run();
        } else {
          await env.DB.prepare(
            `INSERT INTO video_unlocks (
               id, user_id, video_id, group_id, completed_ad_ids_json, pending_step_ad_id, pending_step_started_at
             ) VALUES (?, ?, ?, ?, '[]', ?, ?)`
          )
            .bind(
              generateId('unl'),
              user.id,
              videoId,
              adRow?.group_id ?? 'grp-standard',
              effectiveAdId,
              startedAt
            )
            .run();
        }
      }
    }

    return jsonResponse(
      {
        ok: true,
        startedAt,
        countdownSeconds: adRow?.countdown_seconds ?? 5,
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

    const videoRow = await env.DB.prepare(
      `SELECT id, assigned_ad_urls_json FROM videos WHERE id = ? LIMIT 1`
    )
      .bind(videoId)
      .first<{ id: string; assigned_ad_urls_json: string | null }>();

    // Verify ad URL belongs to the post's 5 assigned slots when provided
    if (videoRow && adUrl) {
      try {
        const assigned = JSON.parse(videoRow.assigned_ad_urls_json || '[]');
        if (Array.isArray(assigned) && assigned.length >= ADS_PER_VIDEO && !assigned.includes(adUrl)) {
          return jsonResponse(
            {
              recorded: false,
              verified: false,
              verifiedView: false,
              error: 'Advertisement URL does not match this post.',
            },
            { status: 400, headers: cors }
          );
        }
      } catch {
        // ignore malformed legacy JSON
      }
    }

    let completed: string[] = [];
    let unlockedUntil: string | null = null;
    let isDuplicate = false;

    if (user && videoRow) {
      const unlockRow = await env.DB.prepare(
        `SELECT id, completed_ad_ids_json, unlocked_until, pending_step_ad_id, pending_step_started_at
         FROM video_unlocks WHERE user_id = ? AND video_id = ? ORDER BY created_at DESC LIMIT 1`
      )
        .bind(user.id, videoId)
        .first<{
          id: string;
          completed_ad_ids_json: string;
          unlocked_until: string | null;
          pending_step_ad_id: string | null;
          pending_step_started_at: string | null;
        }>();

      try {
        const parsed = JSON.parse(unlockRow?.completed_ad_ids_json || '[]');
        if (Array.isArray(parsed)) {
          completed = parsed.filter((x): x is string => typeof x === 'string');
        }
      } catch {
        completed = [];
      }

      isDuplicate = completed.includes(effectiveAdId);

      // Enforce 5-second server-tracked wait if this step was started via /step/start
      if (
        !isDuplicate &&
        unlockRow?.pending_step_ad_id === effectiveAdId &&
        unlockRow.pending_step_started_at
      ) {
        const startedMs = Date.parse(unlockRow.pending_step_started_at);
        const minWaitMs = 4500;
        if (Number.isFinite(startedMs) && now - startedMs < minWaitMs) {
          return jsonResponse(
            {
              recorded: false,
              verified: false,
              verifiedView: false,
              code: 'COUNTDOWN_INCOMPLETE',
              remainingMs: minWaitMs - (now - startedMs),
              error: 'Please wait for the 5-second countdown to finish.',
            },
            { status: 429, headers: cors }
          );
        }
      }

      if (!isDuplicate) {
        completed.push(effectiveAdId);
      }

      unlockedUntil =
        completed.length >= requiredAds
          ? new Date(now + unlockDurationMinutes * 60 * 1000).toISOString()
          : unlockRow?.unlocked_until ?? null;

      if (unlockRow) {
        await env.DB.prepare(
          `UPDATE video_unlocks
           SET completed_ad_ids_json = ?, last_step_at = ?, unlocked_until = ?,
               pending_step_ad_id = NULL, pending_step_started_at = NULL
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

    if (adRow && !isDuplicate) {
      await env.DB.prepare(`UPDATE advertisements SET impressions = impressions + 1 WHERE id = ?`)
        .bind(adRow.id)
        .run();
    }

    return jsonResponse(
      {
        recorded: true,
        verified: true,
        verifiedView: false,
        duplicate: isDuplicate,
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
      return authFailedResponse(request, cors);
    }
    if (user.role !== 'admin' || !isAuthorizedAdminEmail(env, user.email)) {
      return jsonResponse({ error: 'Access Denied.' }, { status: 403, headers: cors });
    }

    // Legacy overview endpoint (kept compatible)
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

    // Complete live status dashboard
    if (path === '/api/admin/status' && method === 'GET') {
      const [
        usersCount,
        videoStats,
        creatorsCount,
        adVisitsRow,
        activeAdsRow,
        storage,
        missingTables,
      ] = await Promise.all([
        env.DB.prepare(`SELECT COUNT(*) AS count FROM users`).first<{ count: number }>(),
        env.DB.prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS published,
             SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
             SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
             COALESCE(SUM(views), 0) AS total_views
           FROM videos`
        ).first<{
          total: number;
          published: number;
          pending: number;
          rejected: number;
          total_views: number;
        }>(),
        env.DB.prepare(`SELECT COUNT(*) AS count FROM creators`).first<{ count: number }>(),
        env.DB.prepare(
          `SELECT COALESCE(SUM(impressions), 0) AS total_visits FROM advertisements WHERE id LIKE 'ad-pool-%'`
        ).first<{ total_visits: number }>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS count FROM advertisements WHERE id LIKE 'ad-pool-%' AND enabled = 1`
        ).first<{ count: number }>(),
        computeStorageSummary(env),
        getMissingTables(env.DB),
      ]);

      return jsonResponse(
        {
          totalUsers: Number(usersCount?.count ?? 0),
          totalVideos: Number(videoStats?.total ?? 0),
          totalPosts: Number(videoStats?.total ?? 0),
          publishedVideos: Number(videoStats?.published ?? 0),
          publishedPosts: Number(videoStats?.published ?? 0),
          pendingVideos: Number(videoStats?.pending ?? 0),
          pendingPosts: Number(videoStats?.pending ?? 0),
          rejectedVideos: Number(videoStats?.rejected ?? 0),
          rejectedPosts: Number(videoStats?.rejected ?? 0),
          totalVideoViews: Number(videoStats?.total_views ?? 0),
          totalContentViews: Number(videoStats?.total_views ?? 0),
          totalCreators: Number(creatorsCount?.count ?? 0),
          totalAdVisits: Number(adVisitsRow?.total_visits ?? 0),
          totalAdvertisementViews: Number(adVisitsRow?.total_visits ?? 0),
          protectedAdPoolCount: PLATFORM_AD_URLS.length,
          activeAdPoolCount: Number(activeAdsRow?.count ?? 0),
          adsPerVideo: ADS_PER_VIDEO,
          storage,
          database: {
            name: 'pom-pom-group-db',
            binding: 'DB',
            schemaReady: missingTables.length === 0,
            missingTables,
          },
        },
        { headers: cors }
      );
    }

    // Real storage status & asset listing
    if (path === '/api/admin/storage' && method === 'GET') {
      const [summary, assetsRes, usedRefs] = await Promise.all([
        computeStorageSummary(env),
        env.DB.prepare(
          `SELECT id, asset_type, file_name, mime_type, size_bytes, total_chunks, uploaded_chunks, storage_backend, status, created_at
           FROM media_assets ORDER BY created_at DESC LIMIT 200`
        ).all<{
          id: string;
          asset_type: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          total_chunks: number;
          uploaded_chunks: number;
          storage_backend: string;
          status: string;
          created_at: string;
        }>(),
        Promise.all([
          env.DB.prepare(`SELECT DISTINCT media_asset_id AS id FROM video_parts`).all<{ id: string }>(),
          env.DB.prepare(`SELECT DISTINCT thumbnail_asset_id AS id FROM videos WHERE thumbnail_asset_id IS NOT NULL`).all<{ id: string }>(),
          env.DB.prepare(`SELECT DISTINCT banner_asset_id AS id FROM videos WHERE banner_asset_id IS NOT NULL`).all<{ id: string }>(),
          env.DB.prepare(`SELECT DISTINCT image_asset_id AS id FROM site_banners WHERE image_asset_id IS NOT NULL`).all<{ id: string }>(),
        ]),
      ]);

      const referencedIds = new Set<string>();
      for (const group of usedRefs) {
        for (const r of group.results) {
          if (r.id) referencedIds.add(r.id);
        }
      }

      return jsonResponse(
        {
          summary,
          assets: assetsRes.results.map((a) => ({
            id: a.id,
            assetType: a.asset_type,
            fileName: a.file_name,
            mimeType: a.mime_type,
            sizeBytes: Number(a.size_bytes ?? 0),
            totalChunks: Number(a.total_chunks ?? 1),
            uploadedChunks: Number(a.uploaded_chunks ?? 0),
            storageBackend: a.storage_backend,
            status: a.status,
            inUse: referencedIds.has(a.id),
            url: a.status === 'ready' ? `/api/media/${encodeURIComponent(a.id)}` : null,
            createdAt: a.created_at,
          })),
        },
        { headers: cors }
      );
    }

    // Initialize chunked media upload (supports R2 when bound, otherwise D1 chunked storage)
    if (path === '/api/admin/media/init' && method === 'POST') {
      const body = await readJsonBody<{
        assetType?: 'video' | 'thumbnail' | 'banner' | 'logo';
        fileName?: string;
        mimeType?: string;
        sizeBytes?: number;
      }>(request);

      const assetType = body?.assetType;
      if (
        assetType !== 'video' &&
        assetType !== 'thumbnail' &&
        assetType !== 'banner' &&
        assetType !== 'logo'
      ) {
        return jsonResponse({ error: 'Invalid media asset type.' }, { status: 400, headers: cors });
      }

      const fileName = sanitizeFileName(body?.fileName ?? 'file');
      const mimeType = (body?.mimeType ?? '').trim().toLowerCase();
      const sizeBytes = Math.floor(Number(body?.sizeBytes ?? 0));

      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
        return jsonResponse({ error: 'File size must be greater than zero.' }, { status: 400, headers: cors });
      }

      const hasR2 = Boolean(env.MEDIA_BUCKET);
      if (assetType === 'video') {
        if (!ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
          return jsonResponse(
            { error: 'Unsupported video format. Please upload MP4, WebM, MOV, MKV, or 3GP.' },
            { status: 400, headers: cors }
          );
        }
        const maxAllowed = hasR2 ? MAX_VIDEO_FILE_BYTES : MAX_D1_VIDEO_FILE_BYTES;
        if (sizeBytes > maxAllowed) {
          return jsonResponse(
            {
              error: `Video file exceeds the ${Math.round(maxAllowed / (1024 * 1024))} MB limit for ${
                hasR2 ? 'R2' : 'D1'
              } storage.`,
            },
            { status: 413, headers: cors }
          );
        }
      } else {
        if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
          return jsonResponse(
            { error: 'Unsupported image format. Please upload JPG, PNG, or WebP.' },
            { status: 400, headers: cors }
          );
        }
        if (sizeBytes > MAX_IMAGE_FILE_BYTES) {
          return jsonResponse(
            { error: 'Image file exceeds the 10 MB limit.' },
            { status: 413, headers: cors }
          );
        }
      }

      const storageSummary = await computeStorageSummary(env);
      if (sizeBytes > storageSummary.availableBytes) {
        return jsonResponse(
          { error: 'Not enough available storage for this file.' },
          { status: 507, headers: cors }
        );
      }

      const assetId = generateId(assetType === 'video' ? 'vidf' : 'img');
      const totalChunks = Math.max(1, Math.ceil(sizeBytes / MEDIA_CHUNK_SIZE_BYTES));
      const storageBackend = hasR2 ? 'r2' : 'd1';
      const r2Key = hasR2 ? `${assetType}s/${assetId}-${fileName}` : null;

      await env.DB.prepare(
        `INSERT INTO media_assets (
           id, owner_user_id, asset_type, file_name, mime_type, size_bytes,
           total_chunks, uploaded_chunks, storage_backend, r2_key, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'uploading')`
      )
        .bind(
          assetId,
          user.id,
          assetType,
          fileName,
          mimeType,
          sizeBytes,
          totalChunks,
          storageBackend,
          r2Key
        )
        .run();

      return jsonResponse(
        {
          assetId,
          chunkSizeBytes: MEDIA_CHUNK_SIZE_BYTES,
          totalChunks,
          storageBackend,
          url: `/api/media/${encodeURIComponent(assetId)}`,
        },
        { status: 201, headers: cors }
      );
    }

    // Upload a single binary chunk
    const mediaChunkMatch = path.match(/^\/api\/admin\/media\/([^/]+)\/chunk\/(\d+)$/);
    if (mediaChunkMatch && method === 'PUT') {
      const assetId = decodeURIComponent(mediaChunkMatch[1]);
      const chunkIndex = Number(mediaChunkMatch[2]);

      const asset = await env.DB.prepare(
        `SELECT id, total_chunks, storage_backend, r2_key, status FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(assetId)
        .first<{
          id: string;
          total_chunks: number;
          storage_backend: 'd1' | 'r2';
          r2_key: string | null;
          status: string;
        }>();

      if (!asset) {
        return jsonResponse({ error: 'Upload session not found.' }, { status: 404, headers: cors });
      }
      if (asset.status !== 'uploading') {
        return jsonResponse({ error: 'Upload session is already finalized.' }, { status: 409, headers: cors });
      }
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= asset.total_chunks) {
        return jsonResponse({ error: 'Invalid chunk index.' }, { status: 400, headers: cors });
      }

      const rawBuf = await request.arrayBuffer();
      if (rawBuf.byteLength === 0 || rawBuf.byteLength > MEDIA_CHUNK_SIZE_BYTES + 4096) {
        return jsonResponse({ error: 'Invalid chunk size.' }, { status: 400, headers: cors });
      }

      // Store chunk in D1 media_chunks (for both D1 mode and staging before R2 concat)
      await env.DB.prepare(
        `INSERT INTO media_chunks (asset_id, chunk_index, data, size_bytes)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(asset_id, chunk_index) DO UPDATE SET data = excluded.data, size_bytes = excluded.size_bytes`
      )
        .bind(assetId, chunkIndex, rawBuf, rawBuf.byteLength)
        .run();

      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM media_chunks WHERE asset_id = ?`
      )
        .bind(assetId)
        .first<{ cnt: number }>();

      const uploadedChunks = Number(countRow?.cnt ?? 0);
      await env.DB.prepare(`UPDATE media_assets SET uploaded_chunks = ? WHERE id = ?`)
        .bind(uploadedChunks, assetId)
        .run();

      return jsonResponse({ ok: true, assetId, chunkIndex, uploadedChunks, totalChunks: asset.total_chunks }, { headers: cors });
    }

    // Finalize uploaded media asset
    const mediaCompleteMatch = path.match(/^\/api\/admin\/media\/([^/]+)\/complete$/);
    if (mediaCompleteMatch && method === 'POST') {
      const assetId = decodeURIComponent(mediaCompleteMatch[1]);
      const asset = await env.DB.prepare(
        `SELECT id, asset_type, file_name, mime_type, size_bytes, total_chunks, storage_backend, r2_key, status
         FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(assetId)
        .first<{
          id: string;
          asset_type: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          total_chunks: number;
          storage_backend: 'd1' | 'r2';
          r2_key: string | null;
          status: string;
        }>();

      if (!asset) {
        return jsonResponse({ error: 'Upload session not found.' }, { status: 404, headers: cors });
      }
      if (asset.status === 'ready') {
        return jsonResponse(
          {
            asset: {
              id: asset.id,
              assetType: asset.asset_type,
              fileName: asset.file_name,
              mimeType: asset.mime_type,
              sizeBytes: Number(asset.size_bytes ?? 0),
              storageBackend: asset.storage_backend,
              url: `/api/media/${encodeURIComponent(asset.id)}`,
            },
          },
          { headers: cors }
        );
      }

      const chunksStats = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes FROM media_chunks WHERE asset_id = ?`
      )
        .bind(assetId)
        .first<{ cnt: number; bytes: number }>();

      const chunkCount = Number(chunksStats?.cnt ?? 0);
      const actualBytes = Number(chunksStats?.bytes ?? 0);
      if (chunkCount < asset.total_chunks) {
        return jsonResponse(
          { error: `Upload incomplete (${chunkCount}/${asset.total_chunks} chunks received).` },
          { status: 400, headers: cors }
        );
      }

      let finalBackend: 'd1' | 'r2' = asset.storage_backend;
      if (asset.storage_backend === 'r2' && asset.r2_key && env.MEDIA_BUCKET) {
        const allChunks = await env.DB.prepare(
          `SELECT data FROM media_chunks WHERE asset_id = ? ORDER BY chunk_index ASC`
        )
          .bind(assetId)
          .all<{ data: unknown }>();
        const assembled = concatUint8Arrays(allChunks.results.map((r) => toUint8Array(r.data)));
        await env.MEDIA_BUCKET.put(asset.r2_key, assembled, {
          httpMetadata: { contentType: asset.mime_type },
        });
        await env.DB.prepare(`DELETE FROM media_chunks WHERE asset_id = ?`).bind(assetId).run();
        finalBackend = 'r2';
      } else {
        finalBackend = 'd1';
      }

      await env.DB.prepare(
        `UPDATE media_assets SET status = 'ready', size_bytes = ?, uploaded_chunks = ?, storage_backend = ? WHERE id = ?`
      )
        .bind(actualBytes, chunkCount, finalBackend, assetId)
        .run();

      return jsonResponse(
        {
          asset: {
            id: asset.id,
            assetType: asset.asset_type,
            fileName: asset.file_name,
            mimeType: asset.mime_type,
            sizeBytes: actualBytes,
            storageBackend: finalBackend,
            url: `/api/media/${encodeURIComponent(asset.id)}`,
          },
        },
        { headers: cors }
      );
    }

    // Delete unused media asset
    const mediaDeleteMatch = path.match(/^\/api\/admin\/media\/([^/]+)$/);
    if (mediaDeleteMatch && method === 'DELETE') {
      const assetId = decodeURIComponent(mediaDeleteMatch[1]);
      const force = url.searchParams.get('force') === '1';

      const asset = await env.DB.prepare(
        `SELECT id, size_bytes, storage_backend, r2_key FROM media_assets WHERE id = ? LIMIT 1`
      )
        .bind(assetId)
        .first<{ id: string; size_bytes: number; storage_backend: string; r2_key: string | null }>();

      if (!asset) {
        return jsonResponse({ error: 'Media asset not found.' }, { status: 404, headers: cors });
      }

      if (!force) {
        const [partRef, vidRef, bnrRef] = await Promise.all([
          env.DB.prepare(`SELECT id FROM video_parts WHERE media_asset_id = ? LIMIT 1`).bind(assetId).first(),
          env.DB.prepare(
            `SELECT id FROM videos WHERE thumbnail_asset_id = ? OR banner_asset_id = ? LIMIT 1`
          )
            .bind(assetId, assetId)
            .first(),
          env.DB.prepare(`SELECT id FROM site_banners WHERE image_asset_id = ? LIMIT 1`).bind(assetId).first(),
        ]);
        if (partRef || vidRef || bnrRef) {
          return jsonResponse(
            { error: 'This file is currently in use by a video or banner.' },
            { status: 409, headers: cors }
          );
        }
      }

      if (asset.storage_backend === 'r2' && asset.r2_key && env.MEDIA_BUCKET) {
        await env.MEDIA_BUCKET.delete(asset.r2_key);
      }
      await env.DB.prepare(`DELETE FROM media_chunks WHERE asset_id = ?`).bind(assetId).run();
      await env.DB.prepare(`DELETE FROM media_assets WHERE id = ?`).bind(assetId).run();

      return jsonResponse({ ok: true, id: assetId, freedBytes: Number(asset.size_bytes ?? 0) }, { headers: cors });
    }

    // List all posts/videos for admin management (NO raw ad URLs exposed)
    if (path === '/api/admin/videos' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT v.id, v.channel_id, v.title_en, v.title_bn, v.description_en, v.description_bn,
                v.thumbnail_url, v.banner_url, v.thumbnail_asset_id, v.banner_asset_id,
                v.duration_sec, v.views, v.likes_count, v.category_slug, v.access_type,
                v.price_bdt, v.age_restricted, v.status, v.featured_hero, v.parts_count,
                v.assigned_ad_urls_json, v.creator_display_name, v.content_type, v.created_at,
                c.name AS creator_name
         FROM videos v
         LEFT JOIN creators c ON c.id = v.channel_id
         ORDER BY v.created_at DESC
         LIMIT 250`
      ).all<{
        id: string;
        channel_id: string;
        title_en: string;
        title_bn: string;
        description_en: string;
        description_bn: string;
        thumbnail_url: string | null;
        banner_url: string | null;
        thumbnail_asset_id: string | null;
        banner_asset_id: string | null;
        duration_sec: number;
        views: number;
        likes_count: number;
        category_slug: string;
        access_type: string;
        price_bdt: number | null;
        age_restricted: number;
        status: string;
        featured_hero: number;
        parts_count: number;
        assigned_ad_urls_json: string | null;
        creator_display_name: string | null;
        content_type: string | null;
        created_at: string;
        creator_name: string | null;
      }>();

      return jsonResponse(
        {
          videos: rows.results.map((r) => {
            let assignedAdsCount = ADS_PER_VIDEO;
            try {
              const parsed = JSON.parse(r.assigned_ad_urls_json || '[]');
              if (Array.isArray(parsed) && parsed.length > 0) assignedAdsCount = parsed.length;
            } catch {
              assignedAdsCount = ADS_PER_VIDEO;
            }
            return {
              id: r.id,
              channelId: r.channel_id,
              creatorName: (r.creator_display_name ?? '').trim() || r.creator_name || 'POM POM GROUP',
              titleEn: r.title_en,
              titleBn: r.title_bn,
              descriptionEn: r.description_en,
              descriptionBn: r.description_bn,
              thumbnailUrl: r.thumbnail_url ?? undefined,
              bannerUrl: r.banner_url ?? undefined,
              thumbnailAssetId: r.thumbnail_asset_id ?? undefined,
              bannerAssetId: r.banner_asset_id ?? undefined,
              durationSec: Number(r.duration_sec ?? 0),
              views: Number(r.views ?? 0),
              likes: Number(r.likes_count ?? 0),
              categorySlug: r.category_slug,
              accessType: r.access_type,
              priceBdt: r.price_bdt ?? undefined,
              ageRestricted: r.age_restricted === 1,
              status: r.status,
              featuredHero: r.featured_hero === 1,
              contentType: r.content_type === 'video' ? 'video' : 'image_post',
              partsCount: Number(r.parts_count ?? 0),
              assignedAdsCount,
              uploadDate: (r.created_at ?? '').slice(0, 10),
            };
          }),
        },
        { headers: cors }
      );
    }

    // Update video details/status/thumbnail/banner (NEVER modifies assigned_ad_urls_json)
    const adminVideoMatch = path.match(/^\/api\/admin\/videos\/([^/]+)$/);
    if (adminVideoMatch && method === 'PATCH') {
      const videoId = decodeURIComponent(adminVideoMatch[1]);
      const existing = await env.DB.prepare(`SELECT id FROM videos WHERE id = ? LIMIT 1`)
        .bind(videoId)
        .first<{ id: string }>();
      if (!existing) {
        return jsonResponse({ error: 'Video not found.' }, { status: 404, headers: cors });
      }

      const body = await readJsonBody<{
        titleEn?: string;
        titleBn?: string;
        descriptionEn?: string;
        descriptionBn?: string;
        creatorName?: string;
        categorySlug?: string;
        accessType?: 'free' | 'ad_gated' | 'premium';
        priceBdt?: number;
        status?: 'approved' | 'pending' | 'rejected' | 'removed';
        featuredHero?: boolean;
        thumbnailAssetId?: string;
        thumbnailUrl?: string;
        bannerAssetId?: string;
        bannerUrl?: string;
      }>(request);

      const updates: string[] = [];
      const values: unknown[] = [];

      if (typeof body?.titleEn === 'string' && body.titleEn.trim()) {
        updates.push('title_en = ?');
        values.push(body.titleEn.trim().slice(0, 160));
      }
      if (typeof body?.titleBn === 'string') {
        updates.push('title_bn = ?');
        values.push(body.titleBn.trim().slice(0, 160));
      }
      if (typeof body?.descriptionEn === 'string') {
        updates.push('description_en = ?');
        values.push(body.descriptionEn.trim().slice(0, 2000));
      }
      if (typeof body?.descriptionBn === 'string') {
        updates.push('description_bn = ?');
        values.push(body.descriptionBn.trim().slice(0, 2000));
      }
      if (typeof body?.creatorName === 'string') {
        updates.push('creator_display_name = ?');
        values.push(body.creatorName.trim().slice(0, 100));
      }
      if (typeof body?.categorySlug === 'string' && body.categorySlug.trim()) {
        updates.push('category_slug = ?');
        values.push(body.categorySlug.trim().slice(0, 60));
      }
      if (
        body?.accessType === 'free' ||
        body?.accessType === 'ad_gated' ||
        body?.accessType === 'premium'
      ) {
        updates.push('access_type = ?');
        values.push(body.accessType);
        updates.push('price_bdt = ?');
        values.push(
          body.accessType === 'premium' ? Math.max(0, Number(body?.priceBdt ?? 299) || 299) : null
        );
      }
      if (
        body?.status === 'approved' ||
        body?.status === 'pending' ||
        body?.status === 'rejected' ||
        body?.status === 'removed'
      ) {
        updates.push('status = ?');
        values.push(body.status);
      }
      if (typeof body?.featuredHero === 'boolean') {
        updates.push('featured_hero = ?');
        values.push(body.featuredHero ? 1 : 0);
      }
      if (body?.thumbnailAssetId) {
        const thumbAsset = await env.DB.prepare(
          `SELECT id FROM media_assets WHERE id = ? AND status = 'ready' LIMIT 1`
        )
          .bind(body.thumbnailAssetId)
          .first<{ id: string }>();
        if (!thumbAsset) {
          return jsonResponse(
            { error: 'Replacement thumbnail image was not found or is incomplete.' },
            { status: 400, headers: cors }
          );
        }
        updates.push('thumbnail_asset_id = ?');
        values.push(thumbAsset.id);
        updates.push('thumbnail_url = ?');
        values.push(`/api/media/${encodeURIComponent(thumbAsset.id)}`);
      } else if (typeof body?.thumbnailUrl === 'string' && isSafeRelativeOrHttpUrl(body.thumbnailUrl)) {
        updates.push('thumbnail_url = ?');
        values.push(body.thumbnailUrl.trim());
      }
      if (body?.bannerAssetId) {
        const bannerAsset = await env.DB.prepare(
          `SELECT id FROM media_assets WHERE id = ? AND status = 'ready' LIMIT 1`
        )
          .bind(body.bannerAssetId)
          .first<{ id: string }>();
        if (!bannerAsset) {
          return jsonResponse(
            { error: 'Replacement banner image was not found or is incomplete.' },
            { status: 400, headers: cors }
          );
        }
        updates.push('banner_asset_id = ?');
        values.push(bannerAsset.id);
        updates.push('banner_url = ?');
        values.push(`/api/media/${encodeURIComponent(bannerAsset.id)}`);
      } else if (typeof body?.bannerUrl === 'string' && isSafeRelativeOrHttpUrl(body.bannerUrl)) {
        updates.push('banner_url = ?');
        values.push(body.bannerUrl.trim());
      }

      if (updates.length > 0) {
        values.push(videoId);
        await env.DB.prepare(`UPDATE videos SET ${updates.join(', ')} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      return jsonResponse({ ok: true, id: videoId }, { headers: cors });
    }

    if (adminVideoMatch && method === 'DELETE') {
      const videoId = decodeURIComponent(adminVideoMatch[1]);
      await env.DB.prepare(`DELETE FROM video_parts WHERE video_id = ?`).bind(videoId).run();
      await env.DB.prepare(`DELETE FROM videos WHERE id = ?`).bind(videoId).run();
      return jsonResponse({ ok: true, id: videoId }, { headers: cors });
    }

    // List registered users with real video counts and upload permission
    if (path === '/api/admin/users' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT u.id, u.full_name, u.email, u.mobile, u.role, u.status, u.can_upload, u.avatar_tone, u.created_at,
                (SELECT COUNT(*) FROM videos v INNER JOIN creators c ON c.id = v.channel_id WHERE c.owner_user_id = u.id) AS videos_count
         FROM users u
         ORDER BY u.created_at DESC LIMIT 200`
      ).all<Omit<DbUserRow, 'password_hash'> & { videos_count: number }>();

      return jsonResponse(
        {
          users: rows.results.map((r) => ({
            id: r.id,
            fullName: r.full_name,
            email: r.email,
            mobile: r.mobile,
            role: r.role,
            status: r.status,
            canUpload: r.can_upload === undefined ? true : r.can_upload === 1,
            videosCount: Number(r.videos_count ?? 0),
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

    const userUploadMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/upload-permission$/);
    if (userUploadMatch && method === 'PATCH') {
      const targetId = decodeURIComponent(userUploadMatch[1]);
      const body = await readJsonBody<{ canUpload?: boolean }>(request);
      const nextVal = body?.canUpload ? 1 : 0;
      await env.DB.prepare(
        `UPDATE users SET can_upload = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(nextVal, targetId)
        .run();
      return jsonResponse({ ok: true, id: targetId, canUpload: nextVal === 1 }, { headers: cors });
    }

    const userVideosMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/videos$/);
    if (userVideosMatch && method === 'GET') {
      const targetId = decodeURIComponent(userVideosMatch[1]);
      const rows = await env.DB.prepare(
        `SELECT v.id, v.title_en, v.status, v.views, v.parts_count, v.created_at
         FROM videos v
         INNER JOIN creators c ON c.id = v.channel_id
         WHERE c.owner_user_id = ?
         ORDER BY v.created_at DESC`
      )
        .bind(targetId)
        .all<{
          id: string;
          title_en: string;
          status: string;
          views: number;
          parts_count: number;
          created_at: string;
        }>();
      return jsonResponse(
        {
          videos: rows.results.map((r) => ({
            id: r.id,
            titleEn: r.title_en,
            status: r.status,
            views: Number(r.views ?? 0),
            partsCount: Number(r.parts_count ?? 0),
            uploadDate: (r.created_at ?? '').slice(0, 10),
          })),
        },
        { headers: cors }
      );
    }

    // Delete a non-admin user account (with session revocation & safety checks)
    const userDeleteMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (userDeleteMatch && method === 'DELETE') {
      const targetId = decodeURIComponent(userDeleteMatch[1]);
      if (targetId === user.id) {
        return jsonResponse(
          { error: 'Cannot delete your own administrator account.' },
          { status: 400, headers: cors }
        );
      }
      const target = await env.DB.prepare(
        `SELECT id, role, email FROM users WHERE id = ? LIMIT 1`
      )
        .bind(targetId)
        .first<{ id: string; role: string; email: string }>();
      if (!target) {
        return jsonResponse({ error: 'User account not found.' }, { status: 404, headers: cors });
      }
      if (target.role === 'admin' && isAuthorizedAdminEmail(env, target.email)) {
        return jsonResponse(
          { error: 'Cannot delete the authorized administrator account.' },
          { status: 403, headers: cors }
        );
      }
      await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId).run();
      await env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(targetId).run();
      return jsonResponse({ ok: true, id: targetId }, { headers: cors });
    }

    // Read-only Security & Session Health (NEVER exposes admin email, secrets, or tokens)
    if (path === '/api/admin/security' && method === 'GET') {
      const currentRawToken = extractAuthToken(request);
      const currentTokenHash = currentRawToken ? await hashSessionToken(currentRawToken) : null;
      const [activeSessionsRow, adminSessionsRow, adLockedRow] = await Promise.all([
        env.DB.prepare(
          `SELECT COUNT(*) AS count FROM sessions WHERE datetime(expires_at) > datetime('now')`
        ).first<{ count: number }>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS count FROM sessions WHERE user_id = ? AND datetime(expires_at) > datetime('now')`
        )
          .bind(user.id)
          .first<{ count: number }>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS count FROM advertisements WHERE id LIKE 'ad-pool-%' AND enabled = 1`
        ).first<{ count: number }>(),
      ]);

      return jsonResponse(
        {
          adminSecretConfigured: Boolean(getConfiguredAdminEmail(env)),
          adminPasswordSecretSet: Boolean(env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 8),
          d1Bound: Boolean(env.DB),
          r2Bound: Boolean(env.MEDIA_BUCKET),
          httpsRequest: isHttpsRequest(request),
          cookiePolicy: isHttpsRequest(request)
            ? 'HttpOnly; Secure; SameSite=None; Partitioned'
            : 'HttpOnly; SameSite=Lax',
          passwordHashing: 'PBKDF2-SHA256 (100,000 iterations)',
          sessionTokenStorage: 'SHA-256 hash in D1',
          csrfProtection: true,
          adPoolLocked: true,
          activeAdPoolSlots: Number(adLockedRow?.count ?? 0),
          totalAdPoolSlots: PLATFORM_AD_URLS.length,
          activeSessionsTotal: Number(activeSessionsRow?.count ?? 0),
          activeAdminSessions: Number(adminSessionsRow?.count ?? 0),
          hasCurrentSessionHash: Boolean(currentTokenHash),
        },
        { headers: cors }
      );
    }

    // Revoke all other sessions while preserving the current admin session
    if (path === '/api/admin/security/revoke-other-sessions' && method === 'POST') {
      const currentRawToken = extractAuthToken(request);
      if (!currentRawToken) {
        return authFailedResponse(request, cors);
      }
      const currentTokenHash = await hashSessionToken(currentRawToken);
      const res = await env.DB.prepare(`DELETE FROM sessions WHERE token_hash != ?`)
        .bind(currentTokenHash)
        .run();
      return jsonResponse(
        { ok: true, revokedCount: Number(res.meta?.changes ?? 0) },
        { headers: cors }
      );
    }

    // Creator Management (real D1 creators table + post counts & total views)
    if (path === '/api/admin/creators' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT c.id, c.owner_user_id, c.name, c.handle, c.status, c.verified, c.created_at,
                u.full_name AS owner_name, u.can_upload AS owner_can_upload,
                (SELECT COUNT(*) FROM videos v WHERE v.channel_id = c.id) AS posts_count,
                (SELECT COALESCE(SUM(v.views), 0) FROM videos v WHERE v.channel_id = c.id) AS total_views
         FROM creators c
         LEFT JOIN users u ON u.id = c.owner_user_id
         ORDER BY c.created_at DESC
         LIMIT 200`
      ).all<{
        id: string;
        owner_user_id: string | null;
        name: string;
        handle: string;
        status: string;
        verified: number;
        created_at: string;
        owner_name: string | null;
        owner_can_upload: number | null;
        posts_count: number;
        total_views: number;
      }>();

      return jsonResponse(
        {
          creators: rows.results.map((r) => ({
            id: r.id,
            ownerUserId: r.owner_user_id ?? undefined,
            name: r.name,
            handle: r.handle,
            ownerName: r.owner_name ?? r.name,
            status: r.status,
            verified: r.verified === 1,
            canUpload: r.owner_can_upload === null ? true : r.owner_can_upload === 1,
            postsCount: Number(r.posts_count ?? 0),
            totalViews: Number(r.total_views ?? 0),
            createdAt: (r.created_at ?? '').slice(0, 10),
          })),
        },
        { headers: cors }
      );
    }

    const creatorStatusMatch = path.match(/^\/api\/admin\/creators\/([^/]+)\/status$/);
    if (creatorStatusMatch && method === 'PATCH') {
      const creatorId = decodeURIComponent(creatorStatusMatch[1]);
      const body = await readJsonBody<{ status?: string; verified?: boolean }>(request);
      const nextStatus = body?.status;
      if (nextStatus !== undefined && nextStatus !== 'active' && nextStatus !== 'suspended' && nextStatus !== 'pending') {
        return jsonResponse({ error: 'Invalid creator status.' }, { status: 400, headers: cors });
      }
      const existingCreator = await env.DB.prepare(`SELECT id FROM creators WHERE id = ? LIMIT 1`)
        .bind(creatorId)
        .first<{ id: string }>();
      if (!existingCreator) {
        return jsonResponse({ error: 'Creator not found.' }, { status: 404, headers: cors });
      }
      const updates: string[] = [];
      const values: unknown[] = [];
      if (nextStatus) {
        updates.push('status = ?');
        values.push(nextStatus);
      }
      if (typeof body?.verified === 'boolean') {
        updates.push('verified = ?');
        values.push(body.verified ? 1 : 0);
      }
      if (updates.length > 0) {
        values.push(creatorId);
        await env.DB.prepare(`UPDATE creators SET ${updates.join(', ')} WHERE id = ?`)
          .bind(...values)
          .run();
      }
      return jsonResponse({ ok: true, id: creatorId }, { headers: cors });
    }

    // READ-ONLY Protected Advertisement Pool Summary (NEVER returns or edits raw URLs)
    if (path === '/api/admin/ads/summary' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT sort_order, enabled, impressions, verified_completions
         FROM advertisements WHERE id LIKE 'ad-pool-%' ORDER BY sort_order ASC`
      ).all<{
        sort_order: number;
        enabled: number;
        impressions: number;
        verified_completions: number;
      }>();

      const totalVisits = rows.results.reduce((s, r) => s + Number(r.impressions ?? 0), 0);
      const activeSlots = rows.results.filter((r) => r.enabled === 1).length;

      return jsonResponse(
        {
          locked: true,
          totalSlots: PLATFORM_AD_URLS.length,
          activeSlots,
          adsPerVideo: ADS_PER_VIDEO,
          totalVisits,
          slots: rows.results.map((r, i) => ({
            slotNumber: r.sort_order || i + 1,
            label: `Protected Sponsor Slot ${String(r.sort_order || i + 1).padStart(2, '0')}`,
            enabled: r.enabled === 1,
            visits: Number(r.impressions ?? 0),
          })),
        },
        { headers: cors }
      );
    }

    // Explicitly lock the 11 platform advertisement URLs from admin modification
    if (path === '/api/admin/ads' && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      return jsonResponse(
        {
          error:
            'The 11 platform advertisement URLs are locked on the backend and cannot be edited, deleted, or replaced through the Admin Panel.',
          code: 'AD_POOL_LOCKED',
        },
        { status: 403, headers: cors }
      );
    }

    // Homepage Banner Management (D1-backed)
    if (path === '/api/admin/banners' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT id, title_en, title_bn, subtitle_en, subtitle_bn, image_asset_id, image_url, link_to, active, sort_order, created_at
         FROM site_banners ORDER BY sort_order ASC, created_at DESC`
      ).all<{
        id: string;
        title_en: string;
        title_bn: string;
        subtitle_en: string;
        subtitle_bn: string;
        image_asset_id: string | null;
        image_url: string;
        link_to: string;
        active: number;
        sort_order: number;
        created_at: string;
      }>();

      return jsonResponse(
        {
          banners: rows.results.map((b) => ({
            id: b.id,
            titleEn: b.title_en,
            titleBn: b.title_bn,
            subtitleEn: b.subtitle_en,
            subtitleBn: b.subtitle_bn,
            imageAssetId: b.image_asset_id ?? undefined,
            imageUrl: b.image_url,
            linkTo: b.link_to,
            active: b.active === 1,
            order: b.sort_order,
            createdAt: b.created_at,
          })),
        },
        { headers: cors }
      );
    }

    if (path === '/api/admin/banners' && method === 'POST') {
      const body = await readJsonBody<{
        id?: string;
        titleEn?: string;
        titleBn?: string;
        subtitleEn?: string;
        subtitleBn?: string;
        imageAssetId?: string;
        imageUrl?: string;
        linkTo?: string;
        active?: boolean;
        order?: number;
      }>(request);

      const titleEn = (body?.titleEn ?? '').trim();
      if (!titleEn) {
        return jsonResponse({ error: 'Banner title is required.' }, { status: 400, headers: cors });
      }
      let imageAssetId = body?.imageAssetId ?? null;
      let imageUrl = '';
      if (imageAssetId) {
        const bannerAsset = await env.DB.prepare(
          `SELECT id, status FROM media_assets WHERE id = ? LIMIT 1`
        )
          .bind(imageAssetId)
          .first<{ id: string; status: string }>();
        if (!bannerAsset || bannerAsset.status !== 'ready') {
          return jsonResponse(
            { error: 'Uploaded banner image was not found or did not finish uploading.' },
            { status: 400, headers: cors }
          );
        }
        imageAssetId = bannerAsset.id;
        imageUrl = `/api/media/${encodeURIComponent(bannerAsset.id)}`;
      } else if (body?.imageUrl && isSafeRelativeOrHttpUrl(body.imageUrl)) {
        imageUrl = body.imageUrl.trim();
      } else {
        return jsonResponse({ error: 'Please upload a banner image.' }, { status: 400, headers: cors });
      }

      const id = body?.id || generateId('bnr');
      const linkTo = (body?.linkTo ?? '/').trim();
      const safeLink = linkTo.startsWith('/') || isSafeHttpUrl(linkTo) ? linkTo : '/';
      const sortOrder = Math.max(1, Number(body?.order ?? 1) || 1);

      await env.DB.prepare(
        `INSERT INTO site_banners (
           id, title_en, title_bn, subtitle_en, subtitle_bn, image_asset_id, image_url, link_to, active, sort_order
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title_en = excluded.title_en,
           title_bn = excluded.title_bn,
           subtitle_en = excluded.subtitle_en,
           subtitle_bn = excluded.subtitle_bn,
           image_asset_id = excluded.image_asset_id,
           image_url = excluded.image_url,
           link_to = excluded.link_to,
           active = excluded.active,
           sort_order = excluded.sort_order`
      )
        .bind(
          id,
          titleEn.slice(0, 120),
          (body?.titleBn ?? titleEn).trim().slice(0, 120),
          (body?.subtitleEn ?? '').trim().slice(0, 200),
          (body?.subtitleBn ?? body?.subtitleEn ?? '').trim().slice(0, 200),
          imageAssetId,
          imageUrl,
          safeLink,
          body?.active === false ? 0 : 1,
          sortOrder
        )
        .run();

      return jsonResponse({ ok: true, id, imageUrl }, { status: 201, headers: cors });
    }

    const bannerDeleteMatch = path.match(/^\/api\/admin\/banners\/([^/]+)$/);
    if (bannerDeleteMatch && method === 'DELETE') {
      const id = decodeURIComponent(bannerDeleteMatch[1]);
      await env.DB.prepare(`DELETE FROM site_banners WHERE id = ?`).bind(id).run();
      return jsonResponse({ ok: true, id }, { headers: cors });
    }

    // D1-Backed App & Website Settings
    if (path === '/api/admin/settings' && method === 'GET') {
      const row = await env.DB.prepare(
        `SELECT value_json, updated_at FROM app_settings WHERE key = 'site_settings' LIMIT 1`
      ).first<{ value_json: string; updated_at: string }>();
      let settings: Record<string, unknown> | null = null;
      if (row?.value_json) {
        try {
          settings = JSON.parse(row.value_json) as Record<string, unknown>;
        } catch {
          settings = null;
        }
      }
      return jsonResponse({ settings, updatedAt: row?.updated_at ?? null }, { headers: cors });
    }

    if (path === '/api/admin/settings' && method === 'PATCH') {
      const body = await readJsonBody<{ settings?: Record<string, unknown> }>(request);
      if (!body?.settings || typeof body.settings !== 'object') {
        return jsonResponse({ error: 'Invalid settings payload.' }, { status: 400, headers: cors });
      }
      const serialized = JSON.stringify(body.settings);
      await env.DB.prepare(
        `INSERT INTO app_settings (key, value_json, updated_at)
         VALUES ('site_settings', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      )
        .bind(serialized)
        .run();
      return jsonResponse({ ok: true, updatedAt: new Date().toISOString() }, { headers: cors });
    }

    // Database Status Diagnostics (safe read-only counts across all D1 tables)
    if (path === '/api/admin/database-status' && method === 'GET') {
      const existingRows = await env.DB.prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table'`
      ).all<{ name: string }>();
      const existingSet = new Set(existingRows.results.map((r) => r.name));
      const tables: Array<{ name: string; exists: boolean; rowCount: number }> = [];

      for (const tableName of ALL_ADMIN_INSPECT_TABLES) {
        if (!existingSet.has(tableName)) {
          tables.push({ name: tableName, exists: false, rowCount: 0 });
          continue;
        }
        const cntRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName}`).first<{
          cnt: number;
        }>();
        tables.push({ name: tableName, exists: true, rowCount: Number(cntRow?.cnt ?? 0) });
      }

      const missingTables = tables.filter((t) => !t.exists).map((t) => t.name);
      return jsonResponse(
        {
          databaseName: 'pom-pom-group-db',
          binding: 'DB',
          connected: true,
          schemaReady: missingTables.length === 0,
          missingTables,
          storageProvider: env.MEDIA_BUCKET ? 'Cloudflare R2 + D1' : 'Cloudflare D1 Chunked Storage',
          tables,
        },
        { headers: cors }
      );
    }

    if (path === '/api/admin/database-verify' && method === 'POST') {
      initializedDbs.delete(env.DB);
      await ensureRequiredSchema(env.DB);
      const missingTables = await getMissingTables(env.DB);
      return jsonResponse(
        {
          ok: missingTables.length === 0,
          schemaReady: missingTables.length === 0,
          missingTables,
        },
        { headers: cors }
      );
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
