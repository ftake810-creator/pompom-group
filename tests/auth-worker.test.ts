import { describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { handleApiRequest } from '../worker/index';
import type { D1Database, D1PreparedStatement, WorkerEnv } from '../worker/types';

function createSqliteD1Adapter(schemaSql: string): { db: D1Database; raw: Database } {
  const sqlite = new Database(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  if (schemaSql.trim()) {
    sqlite.exec(schemaSql);
  }

  const makeStatement = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStatement(sql, values);
    },
    async first<T = Record<string, unknown>>() {
      const stmt = sqlite.query(sql);
      const row = stmt.get(...(params as [])) as T | null;
      return row ?? null;
    },
    async all<T = Record<string, unknown>>() {
      const stmt = sqlite.query(sql);
      const results = stmt.all(...(params as [])) as T[];
      return { results, success: true };
    },
    async run() {
      const stmt = sqlite.query(sql);
      const info = stmt.run(...(params as []));
      return { success: true, meta: { changes: info.changes } };
    },
  });

  return {
    raw: sqlite,
    db: {
      prepare(sql: string) {
        return makeStatement(sql);
      },
    },
  };
}

function loadSchema(): string {
  return readFileSync(resolve(import.meta.dir, '../migrations/0001_initial_schema.sql'), 'utf-8');
}

function extractSessionCookie(res: Response): string | null {
  const header = res.headers.get('set-cookie');
  if (!header) return null;
  const firstPair = header.split(';')[0]?.trim();
  return firstPair?.startsWith('ppg_session=') ? firstPair : null;
}

async function apiCall(
  env: WorkerEnv,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    cookie?: string | null;
    bearer?: string | null;
    origin?: string;
    extraHeaders?: Record<string, string>;
  } = {}
): Promise<Response> {
  const headers = new Headers({
    'X-Requested-With': 'XMLHttpRequest',
  });
  if (init.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (init.cookie) {
    headers.set('Cookie', init.cookie);
  }
  if (init.bearer) {
    headers.set('Authorization', `Bearer ${init.bearer}`);
  }
  if (init.origin) {
    headers.set('Origin', init.origin);
  }
  if (init.extraHeaders) {
    for (const [k, v] of Object.entries(init.extraHeaders)) {
      headers.set(k, v);
    }
  }
  const req = new Request(`https://pompomgroup.example${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  return handleApiRequest(req, env);
}

describe('POM POM GROUP independent Worker + D1 authentication', () => {
  const schemaSql = loadSchema();

  it('reports real D1 binding and schema readiness on /api/health', async () => {
    // Missing DB binding returns 503
    const missingDbRes = await apiCall({} as WorkerEnv, '/api/health');
    expect(missingDbRes.status).toBe(503);
    const missingDb = (await missingDbRes.json()) as { ok: boolean; dbBound: boolean };
    expect(missingDb.ok).toBe(false);
    expect(missingDb.dbBound).toBe(false);

    // Migrated DB returns 200 with dbBound: true & schemaReady: true
    const { db } = createSqliteD1Adapter(schemaSql);
    const okRes = await apiCall({ DB: db }, '/api/health');
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      ok: boolean;
      database: string;
      dbBound: boolean;
      schemaReady: boolean;
    };
    expect(okBody.ok).toBe(true);
    expect(okBody.database).toBe('pom-pom-group-db');
    expect(okBody.dbBound).toBe(true);
    expect(okBody.schemaReady).toBe(true);
  });

  it('handles an empty unmigrated D1 database without HTTP 500, creates missing tables safely, preserves existing users, and auto-logs in', async () => {
    // 1. Missing DB binding returns structured JSON 503 instead of uncaught 500
    const noDbRes = await apiCall({} as WorkerEnv, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Test User',
        email: 'test@example.com',
        mobile: '+8801712345678',
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      },
    });
    expect(noDbRes.status).toBe(503);
    const noDbJson = (await noDbRes.json()) as { error: string; code: string };
    expect(noDbJson.code).toBe('DB_BINDING_MISSING');

    // 2. Completely empty DB (zero tables) — /api/health reports missingTables read-only
    const { db } = createSqliteD1Adapter('');
    const env: WorkerEnv = { DB: db };
    const preHealth = await apiCall(env, '/api/health');
    expect(preHealth.status).toBe(503);
    const preBody = (await preHealth.json()) as {
      ok: boolean;
      dbBound: boolean;
      schemaReady: boolean;
      missingTables: string[];
    };
    expect(preBody.dbBound).toBe(true);
    expect(preBody.schemaReady).toBe(false);
    expect(preBody.missingTables).toContain('users');
    expect(preBody.missingTables).toContain('sessions');

    // 3. Registration succeeds on first call without HTTP 500 and sets HttpOnly session cookie
    const regRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'New Member',
        email: 'newmember@example.com',
        mobile: '+8801711220099',
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      },
    });
    expect(regRes.status).toBe(201);
    const cookie = extractSessionCookie(regRes);
    expect(cookie).toBeTruthy();
    const regData = (await regRes.json()) as { user: { id: string; email: string; role: string } };
    expect(regData.user.email).toBe('newmember@example.com');
    expect(regData.user.role).toBe('user');

    // 4. All required tables now exist and /api/health returns 200 ok: true
    const postHealth = await apiCall(env, '/api/health');
    expect(postHealth.status).toBe(200);
    const postBody = (await postHealth.json()) as {
      ok: boolean;
      schemaReady: boolean;
      missingTables: string[];
    };
    expect(postBody.ok).toBe(true);
    expect(postBody.schemaReady).toBe(true);
    expect(postBody.missingTables.length).toBe(0);

    // 5. Session persists across refresh (auto-login after registration)
    const sessionRes = await apiCall(env, '/api/auth/session', { cookie });
    expect(sessionRes.status).toBe(200);
    const sessionData = (await sessionRes.json()) as { user: { id: string } };
    expect(sessionData.user.id).toBe(regData.user.id);

    // 6. Existing user record is preserved and duplicates are rejected cleanly with 409
    const dupEmailRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Another User',
        email: 'newmember@example.com',
        mobile: '+8801811220099',
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      },
    });
    expect(dupEmailRes.status).toBe(409);

    const dupMobileRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Another User',
        email: 'different@example.com',
        mobile: '+8801711220099',
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      },
    });
    expect(dupMobileRes.status).toBe(409);

    // 7. Mobile login works for the newly registered user
    const mobileLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'mobile',
        identifier: '+8801711220099',
        password: 'StrongPassword1',
      },
    });
    expect(mobileLogin.status).toBe(200);
  });

  it('returns safe JSON error without leaking passwords when D1 throws unexpectedly', async () => {
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return this;
          },
          async first() {
            throw new Error('simulated D1 outage');
          },
          async all() {
            throw new Error('simulated D1 outage');
          },
          async run() {
            throw new Error('simulated D1 outage');
          },
        };
      },
      async batch() {
        throw new Error('simulated D1 outage');
      },
    } as unknown as D1Database;

    const secretPw = 'TopSecretPass#987';
    const res = await apiCall({ DB: brokenDb }, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Test Fail',
        email: 'fail@example.com',
        mobile: '+8801712345679',
        password: secretPw,
        confirmPassword: secretPw,
      },
    });
    expect(res.status).toBe(500);
    const text = await res.text();
    const parsed = JSON.parse(text) as { error: string; code: string };
    expect(parsed.code).toBe('INTERNAL_DB_ERROR');
    expect(text).not.toContain(secretPw);
  });

  it('supports one-time first-run admin setup strictly via server ADMIN_EMAIL secret, locks out repeats, and persists HttpOnly cookie session', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const configuredSecretEmail = 'owner-secret@test.local';

    // 0. Without env.ADMIN_EMAIL secret configured, no account can claim admin
    const unsetEnv: WorkerEnv = { DB: db };
    const unsetStatus = await apiCall(unsetEnv, '/api/auth/admin-setup-status');
    const unsetJson = (await unsetStatus.json()) as { canClaimAdmin: boolean };
    expect(unsetJson.canClaimAdmin).toBe(false);
    const unsetSetup = await apiCall(unsetEnv, '/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Attempt',
        email: configuredSecretEmail,
        mobile: '+8801700000008',
        password: 'StrongAdminPassword!1',
        confirmPassword: 'StrongAdminPassword!1',
      },
    });
    expect(unsetSetup.status).toBe(403);

    const env: WorkerEnv = { DB: db, ADMIN_EMAIL: configuredSecretEmail };

    // 1. With ADMIN_EMAIL set and no admin row yet, one-time claim is permitted without revealing the email
    const statusRes1 = await apiCall(env, '/api/auth/admin-setup-status');
    expect(statusRes1.status).toBe(200);
    const status1Text = await statusRes1.text();
    expect(status1Text).not.toContain(configuredSecretEmail);
    const status1 = JSON.parse(status1Text) as { canClaimAdmin: boolean; hasAdminAccount: boolean };
    expect(status1.canClaimAdmin).toBe(true);
    expect(status1.hasAdminAccount).toBe(false);

    // 1.5 Reject non-matching email on first-run admin setup with generic Access Denied
    const unauthorizedSetup = await apiCall(env, '/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Unauthorized User',
        email: 'other@pompomgroup.example',
        mobile: '+8801700000008',
        password: 'StrongAdminPassword!1',
        confirmPassword: 'StrongAdminPassword!1',
      },
    });
    expect(unauthorizedSetup.status).toBe(403);
    const unauthText = await unauthorizedSetup.text();
    expect(unauthText).not.toContain(configuredSecretEmail);

    // 2. Claim admin account strictly with matching server-secret email
    const setupRes = await apiCall(env, '/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Site Owner',
        email: configuredSecretEmail,
        mobile: '+8801700000009',
        password: 'StrongAdminPassword!1',
        confirmPassword: 'StrongAdminPassword!1',
      },
    });
    expect(setupRes.status).toBe(201);
    const setCookieHeader = setupRes.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=None');
    expect(setCookieHeader).toContain('Partitioned');
    expect(setCookieHeader).toContain('Secure');

    const adminCookie = extractSessionCookie(setupRes);
    expect(adminCookie).toBeTruthy();

    const setupData = (await setupRes.json()) as { user: { role: string; email: string } };
    expect(setupData.user.role).toBe('admin');
    expect(setupData.user.email).toBe(configuredSecretEmail);

    // Password is stored as PBKDF2-SHA256 hash, never plaintext
    const storedAdmin = raw
      .query(`SELECT password_hash FROM users WHERE email = ?`)
      .get(configuredSecretEmail) as { password_hash: string };
    expect(storedAdmin.password_hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(storedAdmin.password_hash).not.toContain('StrongAdminPassword!1');

    // Raw session token is NOT stored in sessions table (only SHA-256 hash)
    const sessionRow = raw.query(`SELECT token_hash FROM sessions LIMIT 1`).get() as {
      token_hash: string;
    };
    expect(adminCookie).not.toContain(sessionRow.token_hash);

    // 3. Second claim is permanently rejected
    const statusRes2 = await apiCall(env, '/api/auth/admin-setup-status');
    const status2 = (await statusRes2.json()) as { canClaimAdmin: boolean; hasAdminAccount: boolean };
    expect(status2.canClaimAdmin).toBe(false);
    expect(status2.hasAdminAccount).toBe(true);

    const repeatRes = await apiCall(env, '/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Attacker',
        email: 'attacker@example.com',
        mobile: '+8801700000099',
        password: 'Password1234',
        confirmPassword: 'Password1234',
      },
    });
    expect(repeatRes.status).toBe(403);

    // 4. Session restores admin role across refresh
    const meRes = await apiCall(env, '/api/auth/session', { cookie: adminCookie });
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as { user: { role: string } };
    expect(meData.user.role).toBe('admin');

    // 5. Admin can access protected /api/admin/* endpoints
    const adminOverview = await apiCall(env, '/api/admin/overview', { cookie: adminCookie });
    expect(adminOverview.status).toBe(200);
    const overviewData = (await adminOverview.json()) as { totalUsers: number };
    expect(overviewData.totalUsers).toBe(1);
  });

  it('registers normal users, enforces email/mobile uniqueness & confirmPassword, logs in via email or mobile, enforces RBAC, and revokes on logout', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const env: WorkerEnv = { DB: db };

    // Reject mismatched confirmPassword
    const mismatchRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Rafi Hasan',
        email: 'rafi@example.com',
        mobile: '+8801711112222',
        password: 'UserPassword123',
        confirmPassword: 'DifferentPassword',
      },
    });
    expect(mismatchRes.status).toBe(400);

    // Valid registration (even if attacker sends role: 'admin', server forces 'user')
    const regRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Rafi Hasan',
        email: 'rafi@example.com',
        mobile: '+8801711112222',
        password: 'UserPassword123',
        confirmPassword: 'UserPassword123',
        role: 'admin',
      },
    });
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as { user: { id: string; role: string; email: string } };
    expect(regData.user.role).toBe('user');

    // Duplicate email rejected
    const dupEmail = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Duplicate Email',
        email: 'rafi@example.com',
        mobile: '+8801899998888',
        password: 'UserPassword123',
        confirmPassword: 'UserPassword123',
      },
    });
    expect(dupEmail.status).toBe(409);

    // Duplicate mobile rejected
    const dupMobile = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Duplicate Mobile',
        email: 'other@example.com',
        mobile: '+8801711112222',
        password: 'UserPassword123',
        confirmPassword: 'UserPassword123',
      },
    });
    expect(dupMobile.status).toBe(409);

    // Wrong password rejected
    const badLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: 'rafi@example.com',
        password: 'WrongPassword',
      },
    });
    expect(badLogin.status).toBe(401);

    // Email + Password login succeeds
    const emailLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: 'RAFI@EXAMPLE.COM',
        password: 'UserPassword123',
      },
    });
    expect(emailLogin.status).toBe(200);
    const emailCookie = extractSessionCookie(emailLogin);
    expect(emailCookie).toBeTruthy();

    // Mobile + Password login succeeds
    const mobileLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'mobile',
        identifier: '+8801711-112222',
        password: 'UserPassword123',
      },
    });
    expect(mobileLogin.status).toBe(200);
    const mobileCookie = extractSessionCookie(mobileLogin);
    expect(mobileCookie).toBeTruthy();

    // Normal user is strictly blocked from all admin endpoints
    expect((await apiCall(env, '/api/admin/overview', { cookie: mobileCookie })).status).toBe(403);
    expect((await apiCall(env, '/api/admin/users', { cookie: mobileCookie })).status).toBe(403);
    expect(
      (
        await apiCall(env, '/api/admin/ads', {
          method: 'POST',
          cookie: mobileCookie,
          body: { targetUrl: 'https://example.com' },
        })
      ).status
    ).toBe(403);

    // Profile update persists in D1
    const patchRes = await apiCall(env, '/api/user/profile', {
      method: 'PATCH',
      cookie: mobileCookie,
      body: { fullName: 'Rafi Updated', mobile: '+8801711112222' },
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { user: { fullName: string } };
    expect(patched.user.fullName).toBe('Rafi Updated');

    // User library endpoints persist in D1 (seed creator + video for foreign keys)
    raw
      .query(
        `INSERT INTO creators (id, owner_user_id, name, handle, status, verified)
         VALUES ('ch-1', ?, 'Test Studio', '@teststudio', 'active', 1)`
      )
      .run(regData.user.id);
    raw
      .query(
        `INSERT INTO videos (id, channel_id, title_en, title_bn, category_slug, access_type, status)
         VALUES ('vid-1', 'ch-1', 'Test Video', 'টেস্ট ভিডিও', 'music', 'free', 'approved')`
      )
      .run();

    expect(
      (await apiCall(env, '/api/videos/vid-1/like', { method: 'POST', cookie: mobileCookie })).status
    ).toBe(200);
    expect(
      (await apiCall(env, '/api/videos/vid-1/save', { method: 'POST', cookie: mobileCookie })).status
    ).toBe(200);
    expect(
      (await apiCall(env, '/api/videos/vid-1/history', { method: 'POST', cookie: mobileCookie }))
        .status
    ).toBe(200);
    expect(
      (
        await apiCall(env, '/api/videos/vid-1/comments', {
          method: 'POST',
          cookie: mobileCookie,
          body: { content: 'Great independent platform!' },
        })
      ).status
    ).toBe(201);

    const libRes = await apiCall(env, '/api/user/library', { cookie: mobileCookie });
    expect(libRes.status).toBe(200);
    const lib = (await libRes.json()) as {
      likedVideoIds: string[];
      savedVideoIds: string[];
      watchHistoryIds: string[];
    };
    expect(lib.likedVideoIds).toContain('vid-1');
    expect(lib.savedVideoIds).toContain('vid-1');
    expect(lib.watchHistoryIds).toContain('vid-1');

    // Logout revokes session in D1
    const logoutRes = await apiCall(env, '/api/auth/logout', {
      method: 'POST',
      cookie: mobileCookie,
    });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');

    const afterLogout = await apiCall(env, '/api/auth/session', { cookie: mobileCookie });
    expect(afterLogout.status).toBe(401);
  });

  it('supports server-secret ADMIN_EMAIL / ADMIN_PASSWORD privately without exposing admin email in responses', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const secretAdminEmail = 'private-owner@test.local';

    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: secretAdminEmail,
      ADMIN_PASSWORD: 'SecretAdminPassword#99',
      ADMIN_NAME: 'POM POM Admin',
    };

    // Public claim is disabled when secrets are configured and email is never returned
    const statusRes = await apiCall(env, '/api/auth/admin-setup-status');
    const statusText = await statusRes.text();
    expect(statusText).not.toContain(secretAdminEmail);
    const status = JSON.parse(statusText) as {
      envAdminConfigured: boolean;
      canClaimAdmin: boolean;
    };
    expect(status.envAdminConfigured).toBe(true);
    expect(status.canClaimAdmin).toBe(false);

    // Registering with the secret admin email returns a generic 409 without revealing admin status
    const hijackRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Hijack Attempt',
        email: secretAdminEmail,
        mobile: '0000000000',
        password: 'OtherPassword123',
        confirmPassword: 'OtherPassword123',
      },
    });
    expect(hijackRes.status).toBe(409);
    const hijackBody = (await hijackRes.json()) as { error: string };
    expect(hijackBody.error).toBe('An account with this email already exists.');
    expect(hijackBody.error.toLowerCase()).not.toContain('admin');

    // Normal user registers using 0000000000 first to test mobile collision guard
    const normalRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Normal User',
        email: 'normal@example.com',
        mobile: '0000000000',
        password: 'NormalPassword123',
        confirmPassword: 'NormalPassword123',
      },
    });
    expect(normalRes.status).toBe(201);
    const normalCookie = extractSessionCookie(normalRes);

    // Normal user hitting admin route gets Access Denied (403)
    const deniedRes = await apiCall(env, '/api/admin/overview', { cookie: normalCookie });
    expect(deniedRes.status).toBe(403);
    const deniedBody = (await deniedRes.json()) as { error: string };
    expect(deniedBody.error).toBe('Access Denied.');

    // Even if a mismatched DB row somehow has role='admin', backend downgrades it to 'user' and denies /api/admin/*
    raw
      .query(`UPDATE users SET role = 'admin' WHERE email = ?`)
      .run('normal@example.com');
    const downgradedMe = await apiCall(env, '/api/auth/session', { cookie: normalCookie });
    const downgradedBody = (await downgradedMe.json()) as { user: { role: string } };
    expect(downgradedBody.user.role).toBe('user');
    const stillDenied = await apiCall(env, '/api/admin/overview', { cookie: normalCookie });
    expect(stillDenied.status).toBe(403);

    // Admin login with wrong password fails generically
    const wrongAdmin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: secretAdminEmail,
        password: 'WrongPassword',
      },
    });
    expect(wrongAdmin.status).toBe(401);

    // Admin login with secret email + password succeeds cleanly despite 0000000000 being taken
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: secretAdminEmail,
        password: 'SecretAdminPassword#99',
      },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin);
    const adminData = (await adminLogin.json()) as { user: { role: string; email: string } };
    expect(adminData.user.role).toBe('admin');
    expect(adminData.user.email).toBe(secretAdminEmail);

    const usersRes = await apiCall(env, '/api/admin/users', { cookie: adminCookie });
    expect(usersRes.status).toBe(200);
    const usersPayload = (await usersRes.json()) as { users: Array<{ email: string }> };
    expect(usersPayload.users.length).toBe(2);
  });

  it('seeds all 11 platform ad URLs, assigns 5 random unique ads per uploaded video, and tracks 1-5 link-visit steps transparently', async () => {
    const expectedAdUrls = [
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

    // Use an existing schema DB without assigned_ad_urls_json to verify safe ALTER TABLE upgrade
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const env: WorkerEnv = { DB: db };

    // Register normal creator user (triggers ensureRequiredSchema + ad seeding)
    const regRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Creator User',
        email: 'creator@example.com',
        mobile: '+8801715556666',
        password: 'CreatorPassword1',
        confirmPassword: 'CreatorPassword1',
      },
    });
    expect(regRes.status).toBe(201);
    const cookie = extractSessionCookie(regRes);

    // All 11 exact ad URLs are seeded into advertisements
    const seededRows = raw
      .query(`SELECT id, target_url FROM advertisements WHERE id LIKE 'ad-pool-%' ORDER BY sort_order ASC`)
      .all() as Array<{ id: string; target_url: string }>;
    expect(seededRows.length).toBe(11);
    expect(seededRows.map((r) => r.target_url)).toEqual(expectedAdUrls);

    // Upload a video attempting to spoof assignedAdUrls — backend must ignore client URLs and assign 5 unique pool URLs
    const uploadRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie,
      body: {
        titleEn: 'Auto Ad Video',
        titleBn: 'অটো অ্যাড ভিডিও',
        categorySlug: 'entertainment',
        accessType: 'ad_gated',
        consentDeclared: true,
        assignedAdUrls: ['https://evil.example/fake-ad'],
      },
    });
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as {
      video: { id: string; assignedAdUrls: string[] };
    };
    const assigned = uploaded.video.assignedAdUrls;
    expect(assigned.length).toBe(5);
    expect(new Set(assigned).size).toBe(5);
    expect(assigned.every((u) => expectedAdUrls.includes(u))).toBe(true);
    expect(assigned).not.toContain('https://evil.example/fake-ad');

    // Subsequent GET /api/videos/:id/ads returns the exact same 5 saved URLs consistently
    const adsRes1 = await apiCall(env, `/api/videos/${uploaded.video.id}/ads`);
    const adsRes2 = await apiCall(env, `/api/videos/${uploaded.video.id}/ads`);
    expect(adsRes1.status).toBe(200);
    const ads1 = (await adsRes1.json()) as { assignedAdUrls: string[] };
    const ads2 = (await adsRes2.json()) as { assignedAdUrls: string[] };
    expect(ads1.assignedAdUrls).toEqual(assigned);
    expect(ads2.assignedAdUrls).toEqual(assigned);

    // Complete sequential 5-step link-visit sequence and verify honest metadata + session persistence
    let lastUnlockedUntil: string | undefined;
    for (let i = 0; i < 5; i++) {
      const adUrl = assigned[i];
      const adIdx = expectedAdUrls.indexOf(adUrl) + 1;
      const adId = `ad-pool-${String(adIdx).padStart(2, '0')}`;
      const stepRes = await apiCall(env, '/api/ad-unlock/step/verify', {
        method: 'POST',
        cookie,
        body: {
          videoId: uploaded.video.id,
          adId,
          adUrl,
          stepOrder: i + 1,
        },
      });
      expect(stepRes.status).toBe(200);
      const stepBody = (await stepRes.json()) as {
        recorded: boolean;
        verifiedView: boolean;
        verificationMode: string;
        completedStepCount: number;
        unlockedUntil?: string;
      };
      expect(stepBody.recorded).toBe(true);
      expect(stepBody.verifiedView).toBe(false);
      expect(stepBody.verificationMode).toBe('link_visit');
      expect(stepBody.completedStepCount).toBe(i + 1);
      if (i < 4) {
        expect(stepBody.unlockedUntil).toBeUndefined();
      } else {
        expect(typeof stepBody.unlockedUntil).toBe('string');
        lastUnlockedUntil = stepBody.unlockedUntil;
      }
    }

    // Session status restores completed unlock so user doesn't have to repeat steps
    const sessionStatus = await apiCall(env, `/api/ad-unlock/session/${uploaded.video.id}`, {
      cookie,
    });
    expect(sessionStatus.status).toBe(200);
    const sessionBody = (await sessionStatus.json()) as {
      completedAdIds: string[];
      unlockedUntil: string | null;
      verificationMode: string;
    };
    expect(sessionBody.completedAdIds.length).toBe(5);
    expect(sessionBody.unlockedUntil).toBe(lastUnlockedUntil ?? null);
    expect(sessionBody.verificationMode).toBe('link_visit');
  });

  it('supports Admin Panel storage, chunked video upload + Range streaming, multi-part videos, locked ads, user upload permissions, banners, settings, and DB status', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const adminEmail = 'admin-panel-test@test.local';
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: 'AdminPanelPassword#1',
      ADMIN_NAME: 'Panel Owner',
    };

    // Log in as authorized admin
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: adminEmail, password: 'AdminPanelPassword#1' },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin);
    expect(adminCookie).toBeTruthy();

    // Register a normal user to verify RBAC + canUpload toggle
    const userReg = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Regular Member',
        email: 'member@example.com',
        mobile: '+8801722334455',
        password: 'MemberPassword123',
        confirmPassword: 'MemberPassword123',
      },
    });
    expect(userReg.status).toBe(201);
    const userCookie = extractSessionCookie(userReg);
    const userId = ((await userReg.json()) as { user: { id: string } }).user.id;

    // Normal user is denied across all new admin routes
    for (const protectedPath of [
      '/api/admin/status',
      '/api/admin/storage',
      '/api/admin/videos',
      '/api/admin/ads/summary',
      '/api/admin/banners',
      '/api/admin/settings',
      '/api/admin/database-status',
    ]) {
      expect((await apiCall(env, protectedPath, { cookie: userCookie })).status).toBe(403);
    }

    // Helper for chunked binary upload (init -> PUT chunk -> complete)
    async function uploadBinary(
      assetType: 'video' | 'thumbnail' | 'banner' | 'logo',
      fileName: string,
      mimeType: string,
      bytes: Uint8Array
    ) {
      const initRes = await apiCall(env, '/api/admin/media/init', {
        method: 'POST',
        cookie: adminCookie,
        body: { assetType, fileName, mimeType, sizeBytes: bytes.byteLength },
      });
      expect(initRes.status).toBe(201);
      const init = (await initRes.json()) as { assetId: string; url: string };

      const chunkReq = new Request(
        `https://pompomgroup.example/api/admin/media/${init.assetId}/chunk/0`,
        {
          method: 'PUT',
          headers: {
            'X-Requested-With': 'XMLHttpRequest',
            Cookie: adminCookie!,
            'Content-Type': 'application/octet-stream',
          },
          body: bytes,
        }
      );
      const chunkRes = await handleApiRequest(chunkReq, env);
      expect(chunkRes.status).toBe(200);

      const completeRes = await apiCall(env, `/api/admin/media/${init.assetId}/complete`, {
        method: 'POST',
        cookie: adminCookie,
      });
      expect(completeRes.status).toBe(200);
      return init;
    }

    // 1. Upload thumbnail + 2 video parts via real chunked D1 storage
    const thumbBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const part1Bytes = new Uint8Array(Array.from({ length: 64 }, (_, i) => i));
    const part2Bytes = new Uint8Array(Array.from({ length: 32 }, (_, i) => 100 + i));

    const thumb = await uploadBinary('thumbnail', 'cover.png', 'image/png', thumbBytes);
    const part1 = await uploadBinary('video', 'episode-1.mp4', 'video/mp4', part1Bytes);
    const part2 = await uploadBinary('video', 'episode-2.mp4', 'video/mp4', part2Bytes);

    // 2. Verify HTTP Range 206 streaming works on /api/media/:id
    const rangeReq = new Request(`https://pompomgroup.example${part1.url}`, {
      method: 'GET',
      headers: { Range: 'bytes=10-19' },
    });
    const rangeRes = await handleApiRequest(rangeReq, env);
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('content-range')).toBe('bytes 10-19/64');
    const slice = new Uint8Array(await rangeRes.arrayBuffer());
    expect(Array.from(slice)).toEqual(Array.from(part1Bytes.slice(10, 20)));

    // 3. Create video as admin with 2 uploaded parts and immediate publish
    const createRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        titleEn: 'Admin Multi-Part Release',
        titleBn: 'অ্যাডমিন মাল্টি-পার্ট',
        categorySlug: 'entertainment',
        accessType: 'ad_gated',
        consentDeclared: true,
        publishStatus: 'approved',
        thumbnailAssetId: thumb.assetId,
        parts: [
          { partNumber: 1, title: 'Part 1', mediaAssetId: part1.assetId },
          { partNumber: 2, title: 'Part 2', mediaAssetId: part2.assetId },
        ],
      },
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      video: { id: string; status: string; assignedAdUrls: string[] };
    };
    expect(created.video.status).toBe('approved');
    expect(created.video.assignedAdUrls.length).toBe(5);
    expect(new Set(created.video.assignedAdUrls).size).toBe(5);

    const beforeEditAds = (
      raw
        .query(`SELECT assigned_ad_urls_json FROM videos WHERE id = ?`)
        .get(created.video.id) as { assigned_ad_urls_json: string }
    ).assigned_ad_urls_json;

    // Public parts endpoint returns both uploaded parts
    const partsRes = await apiCall(env, `/api/videos/${created.video.id}/parts`);
    expect(partsRes.status).toBe(200);
    const partsData = (await partsRes.json()) as { parts: Array<{ partNumber: number; streamUrl: string }> };
    expect(partsData.parts.length).toBe(2);
    expect(partsData.parts[0].streamUrl).toBe(`/api/media/${part1.assetId}`);

    // Admin edit video preserves assigned_ad_urls_json untouched
    const editRes = await apiCall(env, `/api/admin/videos/${created.video.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { titleEn: 'Updated Release Title', status: 'pending' },
    });
    expect(editRes.status).toBe(200);
    const afterEditRow = raw
      .query(`SELECT title_en, status, assigned_ad_urls_json FROM videos WHERE id = ?`)
      .get(created.video.id) as { title_en: string; status: string; assigned_ad_urls_json: string };
    expect(afterEditRow.title_en).toBe('Updated Release Title');
    expect(afterEditRow.status).toBe('pending');
    expect(afterEditRow.assigned_ad_urls_json).toBe(beforeEditAds);

    // 4. Storage reflects actual bytes (8 + 64 + 32 = 104 bytes)
    const storageRes = await apiCall(env, '/api/admin/storage', { cookie: adminCookie });
    expect(storageRes.status).toBe(200);
    const storage = (await storageRes.json()) as {
      summary: { usedBytes: number; videoBytes: number; thumbnailBytes: number };
      assets: Array<{ id: string; inUse: boolean }>;
    };
    expect(storage.summary.usedBytes).toBe(104);
    expect(storage.summary.videoBytes).toBe(96);
    expect(storage.summary.thumbnailBytes).toBe(8);
    expect(storage.assets.every((a) => a.inUse)).toBe(true);

    // 5. Locked ad pool summary leaks zero raw URLs, and mutation methods return 403 AD_POOL_LOCKED
    const adsSummaryRes = await apiCall(env, '/api/admin/ads/summary', { cookie: adminCookie });
    expect(adsSummaryRes.status).toBe(200);
    const adsSummaryText = await adsSummaryRes.text();
    expect(adsSummaryText).not.toContain('arwf.org');
    expect(adsSummaryText).not.toContain('auctionr.org');
    expect(adsSummaryText).not.toContain('asiafilm.org');
    const adsSummary = JSON.parse(adsSummaryText) as { locked: boolean; totalSlots: number; adsPerVideo: number };
    expect(adsSummary.locked).toBe(true);
    expect(adsSummary.totalSlots).toBe(11);
    expect(adsSummary.adsPerVideo).toBe(5);

    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const lockRes = await apiCall(env, '/api/admin/ads', {
        method,
        cookie: adminCookie,
        body: { targetUrl: 'https://evil.example' },
      });
      expect(lockRes.status).toBe(403);
      const lockBody = (await lockRes.json()) as { code: string };
      expect(lockBody.code).toBe('AD_POOL_LOCKED');
    }

    // 6. Toggle normal user's upload permission OFF -> blocks POST /api/videos with 403
    const toggleOffRes = await apiCall(env, `/api/admin/users/${userId}/upload-permission`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { canUpload: false },
    });
    expect(toggleOffRes.status).toBe(200);

    const blockedUpload = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: userCookie,
      body: { titleEn: 'Should Be Blocked', consentDeclared: true },
    });
    expect(blockedUpload.status).toBe(403);

    // Toggle back ON and check user videos list
    const toggleOnRes = await apiCall(env, `/api/admin/users/${userId}/upload-permission`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { canUpload: true },
    });
    expect(toggleOnRes.status).toBe(200);
    const allowedUpload = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: userCookie,
      body: { titleEn: 'User Video', consentDeclared: true, publishStatus: 'approved' },
    });
    expect(allowedUpload.status).toBe(201);
    const allowedData = (await allowedUpload.json()) as { video: { status: string } };
    expect(allowedData.video.status).toBe('approved'); // permitted users publish immediately

    const userVideosRes = await apiCall(env, `/api/admin/users/${userId}/videos`, {
      cookie: adminCookie,
    });
    expect(userVideosRes.status).toBe(200);
    const userVideosData = (await userVideosRes.json()) as { videos: Array<{ titleEn: string }> };
    expect(userVideosData.videos.some((v) => v.titleEn === 'User Video')).toBe(true);

    // 7. Banner CRUD & Settings persistence + public /api/settings
    const bannerImg = await uploadBinary('banner', 'hero.png', 'image/png', thumbBytes);
    const saveBannerRes = await apiCall(env, '/api/admin/banners', {
      method: 'POST',
      cookie: adminCookie,
      body: { titleEn: 'Hero Banner 1', imageAssetId: bannerImg.assetId, linkTo: '/browse' },
    });
    expect(saveBannerRes.status).toBe(201);
    const bannerId = ((await saveBannerRes.json()) as { id: string }).id;

    const listBannersRes = await apiCall(env, '/api/admin/banners', { cookie: adminCookie });
    expect(listBannersRes.status).toBe(200);
    expect(((await listBannersRes.json()) as { banners: unknown[] }).banners.length).toBe(1);

    const delBannerRes = await apiCall(env, `/api/admin/banners/${bannerId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    expect(delBannerRes.status).toBe(200);

    const patchSettingsRes = await apiCall(env, '/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { settings: { siteName: 'POM POM GROUP', ageGateEnabled: true } },
    });
    expect(patchSettingsRes.status).toBe(200);

    const publicSettingsRes = await apiCall(env, '/api/settings');
    expect(publicSettingsRes.status).toBe(200);
    const publicSettings = (await publicSettingsRes.json()) as {
      settings: { siteName: string; ageGateEnabled: boolean };
    };
    expect(publicSettings.settings.siteName).toBe('POM POM GROUP');
    expect(publicSettings.settings.ageGateEnabled).toBe(true);

    // 8. Database status & verify schema
    const dbStatusRes = await apiCall(env, '/api/admin/database-status', { cookie: adminCookie });
    expect(dbStatusRes.status).toBe(200);
    const dbStatus = (await dbStatusRes.json()) as { schemaReady: boolean; tables: Array<{ name: string; exists: boolean }> };
    expect(dbStatus.schemaReady).toBe(true);
    expect(dbStatus.tables.some((t) => t.name === 'media_assets' && t.exists)).toBe(true);
    expect(dbStatus.tables.some((t) => t.name === 'video_parts' && t.exists)).toBe(true);

    const dbVerifyRes = await apiCall(env, '/api/admin/database-verify', {
      method: 'POST',
      cookie: adminCookie,
    });
    expect(dbVerifyRes.status).toBe(200);
    expect(((await dbVerifyRes.json()) as { ok: boolean }).ok).toBe(true);

    // 9. Status dashboard reflects real database counts
    const statusRes = await apiCall(env, '/api/admin/status', { cookie: adminCookie });
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as { totalUsers: number; totalVideos: number };
    expect(statusBody.totalUsers).toBe(2);
    expect(statusBody.totalVideos).toBe(2);

    // 10. Deleting a video removes it cleanly
    const delVideoRes = await apiCall(env, `/api/admin/videos/${created.video.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    expect(delVideoRes.status).toBe(200);
  });

  it('enforces creator image-only uploads, public approved posts & views, creator management, admin creatorName edits, 5-second ad countdown, and duplicate step idempotency', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const adminEmail = 'image-posts-admin@test.local';
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: 'ImagePostAdminPassword#1',
      ADMIN_NAME: 'Panel Owner',
    };

    // Admin login
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: adminEmail, password: 'ImagePostAdminPassword#1' },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin)!;

    // Register creator user
    const creatorReg = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Ariana Rahman',
        email: 'ariana@example.com',
        mobile: '+8801733445566',
        password: 'CreatorPassword#1',
        confirmPassword: 'CreatorPassword#1',
      },
    });
    expect(creatorReg.status).toBe(201);
    const creatorCookie = extractSessionCookie(creatorReg)!;

    // 1. Creator /api/media/init rejects video uploads with 400 and allows thumbnail images
    const videoReject = await apiCall(env, '/api/media/init', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        assetType: 'video',
        fileName: 'clip.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 128,
      },
    });
    expect(videoReject.status).toBe(400);

    const imgBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imgInit = await apiCall(env, '/api/media/init', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        assetType: 'thumbnail',
        fileName: 'post-cover.png',
        mimeType: 'image/png',
        sizeBytes: imgBytes.byteLength,
      },
    });
    expect(imgInit.status).toBe(201);
    const imgData = (await imgInit.json()) as { assetId: string; url: string };

    const imgChunkRes = await handleApiRequest(
      new Request(`https://pompomgroup.example/api/media/${imgData.assetId}/chunk/0`, {
        method: 'PUT',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Cookie: creatorCookie,
          'Content-Type': 'application/octet-stream',
        },
        body: imgBytes,
      }),
      env
    );
    expect(imgChunkRes.status).toBe(200);

    const imgCompleteRes = await apiCall(env, `/api/media/${imgData.assetId}/complete`, {
      method: 'POST',
      cookie: creatorCookie,
    });
    expect(imgCompleteRes.status).toBe(200);

    // 2. Creator publishes an image-based post (immediately public as 'approved')
    const publishedPostRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        titleEn: 'Creator Gallery Post',
        descriptionEn: 'Single image showcase',
        categorySlug: 'entertainment',
        creatorName: 'Ariana Studio',
        thumbnailAssetId: imgData.assetId,
        consentDeclared: true,
        publishStatus: 'approved',
      },
    });
    expect(publishedPostRes.status).toBe(201);
    const pendingPost = (await publishedPostRes.json()) as {
      video: {
        id: string;
        status: string;
        contentType: string;
        creatorName: string;
        assignedAdUrls: string[];
        createdAt: string;
      };
    };
    expect(pendingPost.video.status).toBe('approved');
    expect(pendingPost.video.contentType).toBe('image_post');
    expect(pendingPost.video.creatorName).toBe('Ariana Studio');
    expect(pendingPost.video.assignedAdUrls.length).toBe(5);
    expect(Boolean(pendingPost.video.createdAt)).toBe(true);

    // Duplicate-post guard rejects reusing the same uploaded asset on the same account
    const dupPostRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        titleEn: 'Duplicate Gallery Post',
        categorySlug: 'entertainment',
        thumbnailAssetId: imgData.assetId,
        consentDeclared: true,
      },
    });
    expect(dupPostRes.status).toBe(409);
    expect(((await dupPostRes.json()) as { code: string }).code).toBe('DUPLICATE_POST');

    // Immediately visible on public feed, category filter, and trending filter (no admin wait)
    const feedPublic = (await (await apiCall(env, '/api/videos')).json()) as {
      videos: Array<{ id: string; creatorName: string; contentType: string; views: number }>;
    };
    expect(feedPublic.videos.length).toBe(1);
    expect(feedPublic.videos[0].id).toBe(pendingPost.video.id);

    const catFeed = (await (await apiCall(env, '/api/videos?category=entertainment')).json()) as {
      videos: Array<{ id: string }>;
    };
    expect(catFeed.videos.map((v) => v.id)).toContain(pendingPost.video.id);

    const trendingFeed = (await (await apiCall(env, '/api/videos?category=trending')).json()) as {
      videos: Array<{ id: string }>;
    };
    expect(trendingFeed.videos.map((v) => v.id)).toContain(pendingPost.video.id);

    const wrongCatFeed = (await (await apiCall(env, '/api/videos?category=music')).json()) as {
      videos: Array<{ id: string }>;
    };
    expect(wrongCatFeed.videos.length).toBe(0);

    // Visible from a second distinct user account + cross-user edit/delete blocked (403)
    const viewerReg = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Second Viewer',
        email: 'viewer2@example.com',
        mobile: '+8801744556677',
        password: 'ViewerPassword#2',
        confirmPassword: 'ViewerPassword#2',
      },
    });
    expect(viewerReg.status).toBe(201);
    const viewerCookie = extractSessionCookie(viewerReg)!;
    const viewerFeed = (await (await apiCall(env, '/api/videos', { cookie: viewerCookie })).json()) as {
      videos: Array<{ id: string }>;
    };
    expect(viewerFeed.videos.map((v) => v.id)).toContain(pendingPost.video.id);

    expect(
      (
        await apiCall(env, `/api/creator/posts/${pendingPost.video.id}`, {
          method: 'PATCH',
          cookie: viewerCookie,
          body: { titleEn: 'Hijacked' },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await apiCall(env, `/api/creator/posts/${pendingPost.video.id}`, {
          method: 'DELETE',
          cookie: viewerCookie,
        })
      ).status
    ).toBe(403);

    // Creator sees own post in My Posts and can edit it
    const myPostsRes = await apiCall(env, '/api/creator/posts', { cookie: creatorCookie });
    expect(myPostsRes.status).toBe(200);
    const myPostsData = (await myPostsRes.json()) as {
      posts: Array<{ id: string; status: string; titleEn: string }>;
    };
    expect(myPostsData.posts.length).toBe(1);
    expect(myPostsData.posts[0].status).toBe('approved');

    const creatorEditRes = await apiCall(env, `/api/creator/posts/${pendingPost.video.id}`, {
      method: 'PATCH',
      cookie: creatorCookie,
      body: { titleEn: 'Creator Gallery Post Updated', descriptionEn: 'Updated showcase' },
    });
    expect(creatorEditRes.status).toBe(200);

    // Admin hides post -> disappears from public feed; creator cannot unhide it (403)
    const hideRes = await apiCall(env, `/api/admin/videos/${pendingPost.video.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'rejected' },
    });
    expect(hideRes.status).toBe(200);
    expect(
      ((await (await apiCall(env, '/api/videos')).json()) as { videos: Array<{ id: string }> }).videos.length
    ).toBe(0);
    const creatorUnhideAttempt = await apiCall(env, `/api/creator/posts/${pendingPost.video.id}`, {
      method: 'PATCH',
      cookie: creatorCookie,
      body: { publishStatus: 'approved' },
    });
    expect(creatorUnhideAttempt.status).toBe(403);

    // 3. Admin restores the post & updates creatorName (creator_display_name)
    const patchPost = await apiCall(env, `/api/admin/videos/${pendingPost.video.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'approved', creatorName: 'Ariana Official' },
    });
    expect(patchPost.status).toBe(200);

    const feedAfter = (await (await apiCall(env, '/api/videos')).json()) as {
      videos: Array<{ id: string; creatorName: string; contentType: string; views: number; titleEn: string }>;
    };
    expect(feedAfter.videos.length).toBe(1);
    expect(feedAfter.videos[0].id).toBe(pendingPost.video.id);
    expect(feedAfter.videos[0].titleEn).toBe('Creator Gallery Post Updated');
    expect(feedAfter.videos[0].creatorName).toBe('Ariana Official');
    expect(feedAfter.videos[0].contentType).toBe('image_post');
    expect(feedAfter.videos[0].views).toBe(0);

    // Public view increment works for approved post
    const viewRes1 = await apiCall(env, `/api/videos/${pendingPost.video.id}/view`, {
      method: 'POST',
    });
    expect(viewRes1.status).toBe(200);
    const viewBody1 = (await viewRes1.json()) as { ok: boolean; views: number };
    expect(viewBody1.ok).toBe(true);
    expect(viewBody1.views).toBe(1);

    // 4. Creator Management lists creator with real post count & total views and updates status/verified
    const creatorsRes = await apiCall(env, '/api/admin/creators', { cookie: adminCookie });
    expect(creatorsRes.status).toBe(200);
    const creatorsData = (await creatorsRes.json()) as {
      creators: Array<{ id: string; postsCount: number; totalViews: number; status: string; verified: boolean }>;
    };
    expect(creatorsData.creators.length).toBe(1);
    const creatorRow = creatorsData.creators[0];
    expect(creatorRow.postsCount).toBe(1);
    expect(creatorRow.totalViews).toBe(1);

    const updateCreatorRes = await apiCall(env, `/api/admin/creators/${creatorRow.id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'suspended', verified: true },
    });
    expect(updateCreatorRes.status).toBe(200);

    const creatorsAfter = (await (
      await apiCall(env, '/api/admin/creators', { cookie: adminCookie })
    ).json()) as {
      creators: Array<{ status: string; verified: boolean }>;
    };
    expect(creatorsAfter.creators[0].status).toBe('suspended');
    expect(creatorsAfter.creators[0].verified).toBe(true);

    // Normal user is denied creator management access
    expect((await apiCall(env, '/api/admin/creators', { cookie: creatorCookie })).status).toBe(403);

    // 5. Ad step countdown enforcement (step/start immediately followed by step/verify -> 429)
    const firstAdUrl = pendingPost.video.assignedAdUrls[0];
    const adPoolRow = raw
      .query(`SELECT id, impressions FROM advertisements WHERE target_url = ? LIMIT 1`)
      .get(firstAdUrl) as { id: string; impressions: number };

    const startRes = await apiCall(env, '/api/ad-unlock/step/start', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        videoId: pendingPost.video.id,
        adId: adPoolRow.id,
        adUrl: firstAdUrl,
        stepOrder: 1,
      },
    });
    expect(startRes.status).toBe(200);

    const tooEarlyRes = await apiCall(env, '/api/ad-unlock/step/verify', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        videoId: pendingPost.video.id,
        adId: adPoolRow.id,
        adUrl: firstAdUrl,
        stepOrder: 1,
      },
    });
    expect(tooEarlyRes.status).toBe(429);
    const tooEarlyBody = (await tooEarlyRes.json()) as { code: string };
    expect(tooEarlyBody.code).toBe('COUNTDOWN_INCOMPLETE');

    // Backdate pending_step_started_at by 6 seconds to simulate completed 5s countdown
    const sixSecondsAgo = new Date(Date.now() - 6000).toISOString();
    raw
      .query(`UPDATE video_unlocks SET pending_step_started_at = ? WHERE video_id = ?`)
      .run(sixSecondsAgo, pendingPost.video.id);

    const completeStep1 = await apiCall(env, '/api/ad-unlock/step/verify', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        videoId: pendingPost.video.id,
        adId: adPoolRow.id,
        adUrl: firstAdUrl,
        stepOrder: 1,
      },
    });
    expect(completeStep1.status).toBe(200);

    const afterFirstImpressions = (
      raw.query(`SELECT impressions FROM advertisements WHERE id = ?`).get(adPoolRow.id) as {
        impressions: number;
      }
    ).impressions;
    expect(afterFirstImpressions).toBe(adPoolRow.impressions + 1);

    // Duplicate completion of the same adId must be idempotent and NOT double-increment impressions
    const duplicateStep1 = await apiCall(env, '/api/ad-unlock/step/verify', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        videoId: pendingPost.video.id,
        adId: adPoolRow.id,
        adUrl: firstAdUrl,
        stepOrder: 1,
      },
    });
    expect(duplicateStep1.status).toBe(200);

    const afterDupImpressions = (
      raw.query(`SELECT impressions FROM advertisements WHERE id = ?`).get(adPoolRow.id) as {
        impressions: number;
      }
    ).impressions;
    expect(afterDupImpressions).toBe(afterFirstImpressions);

    // 6. Optional Draft save stays private until creator publishes it, then creator can delete it
    const draftImgInit = await apiCall(env, '/api/media/init', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        assetType: 'thumbnail',
        fileName: 'draft-cover.png',
        mimeType: 'image/png',
        sizeBytes: imgBytes.byteLength,
      },
    });
    expect(draftImgInit.status).toBe(201);
    const draftImg = (await draftImgInit.json()) as { assetId: string };
    await handleApiRequest(
      new Request(`https://pompomgroup.example/api/media/${draftImg.assetId}/chunk/0`, {
        method: 'PUT',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Cookie: creatorCookie,
          'Content-Type': 'application/octet-stream',
        },
        body: imgBytes,
      }),
      env
    );
    expect(
      (await apiCall(env, `/api/media/${draftImg.assetId}/complete`, { method: 'POST', cookie: creatorCookie }))
        .status
    ).toBe(200);

    const draftPostRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: creatorCookie,
      body: {
        titleEn: 'Private Draft Post',
        categorySlug: 'lifestyle',
        thumbnailAssetId: draftImg.assetId,
        consentDeclared: true,
        publishStatus: 'pending',
      },
    });
    expect(draftPostRes.status).toBe(201);
    const draftPostId = ((await draftPostRes.json()) as { video: { id: string; status: string } }).video.id;
    expect(
      ((await (await apiCall(env, '/api/videos')).json()) as { videos: Array<{ id: string }> }).videos.map(
        (v) => v.id
      )
    ).not.toContain(draftPostId);

    const publishDraftRes = await apiCall(env, `/api/creator/posts/${draftPostId}`, {
      method: 'PATCH',
      cookie: creatorCookie,
      body: { publishStatus: 'approved' },
    });
    expect(publishDraftRes.status).toBe(200);
    expect(
      ((await (await apiCall(env, '/api/videos?category=lifestyle')).json()) as {
        videos: Array<{ id: string }>;
      }).videos.map((v) => v.id)
    ).toContain(draftPostId);

    const deleteDraftRes = await apiCall(env, `/api/creator/posts/${draftPostId}`, {
      method: 'DELETE',
      cookie: creatorCookie,
    });
    expect(deleteDraftRes.status).toBe(200);
    expect(
      ((await (await apiCall(env, '/api/videos')).json()) as { videos: Array<{ id: string }> }).videos.map(
        (v) => v.id
      )
    ).not.toContain(draftPostId);
  });

  it('enforces SESSION_EXPIRED vs AUTH_REQUIRED codes, HTTP localhost SameSite=Lax cookies, strict thumbnailAssetId validation, user deletion, and admin security/session revocation', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const adminEmail = 'sec-owner@test.local';
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: 'SecAdminPassword#1',
      ADMIN_NAME: 'Security Owner',
    };

    // 1. Missing cookie -> AUTH_REQUIRED, stale/invalid cookie -> SESSION_EXPIRED
    const noCookieRes = await apiCall(env, '/api/auth/session');
    expect(noCookieRes.status).toBe(401);
    expect(((await noCookieRes.json()) as { code: string }).code).toBe('AUTH_REQUIRED');

    const staleCookieRes = await apiCall(env, '/api/auth/session', {
      cookie: 'ppg_session=expired-invalid-token-value',
    });
    expect(staleCookieRes.status).toBe(401);
    expect(((await staleCookieRes.json()) as { code: string }).code).toBe('SESSION_EXPIRED');
    expect(staleCookieRes.headers.get('set-cookie') ?? '').toContain('Max-Age=0');

    // 2. Plain HTTP localhost uses SameSite=Lax without Secure/Partitioned
    const localHttpReq = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        method: 'email',
        identifier: adminEmail,
        password: 'SecAdminPassword#1',
      }),
    });
    const localHttpRes = await handleApiRequest(localHttpReq, env);
    expect(localHttpRes.status).toBe(200);
    const localCookieHeader = localHttpRes.headers.get('set-cookie') ?? '';
    expect(localCookieHeader).toContain('HttpOnly');
    expect(localCookieHeader).toContain('SameSite=Lax');
    expect(localCookieHeader).not.toContain('Partitioned');

    // 3. HTTPS login gets SameSite=None; Secure; Partitioned
    const adminLogin1 = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: adminEmail, password: 'SecAdminPassword#1' },
    });
    expect(adminLogin1.status).toBe(200);
    const adminCookie1 = extractSessionCookie(adminLogin1)!;

    const adminLogin2 = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: adminEmail, password: 'SecAdminPassword#1' },
    });
    const adminCookie2 = extractSessionCookie(adminLogin2)!;

    const adminMe = (await (await apiCall(env, '/api/auth/session', { cookie: adminCookie1 })).json()) as {
      user: { id: string };
    };

    // 4. Reject missing/unready thumbnailAssetId on POST /api/videos with HTTP 400
    const badAssetPost = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: adminCookie1,
      body: {
        titleEn: 'Invalid Asset Post',
        consentDeclared: true,
        thumbnailAssetId: 'non-existent-asset-id',
      },
    });
    expect(badAssetPost.status).toBe(400);

    // 5. Security status endpoint never leaks admin email
    const secRes = await apiCall(env, '/api/admin/security', { cookie: adminCookie1 });
    expect(secRes.status).toBe(200);
    const secText = await secRes.text();
    expect(secText).not.toContain(adminEmail);
    const secData = JSON.parse(secText) as {
      adminSecretConfigured: boolean;
      adPoolLocked: boolean;
      activeSessionsTotal: number;
    };
    expect(secData.adminSecretConfigured).toBe(true);
    expect(secData.adPoolLocked).toBe(true);
    expect(secData.activeSessionsTotal).toBeGreaterThanOrEqual(2);

    // 6. Revoke all other sessions keeps adminCookie1 active and invalidates adminCookie2
    const revokeRes = await apiCall(env, '/api/admin/security/revoke-other-sessions', {
      method: 'POST',
      cookie: adminCookie1,
    });
    expect(revokeRes.status).toBe(200);
    expect(((await revokeRes.json()) as { revokedCount: number }).revokedCount).toBeGreaterThanOrEqual(1);
    expect((await apiCall(env, '/api/auth/session', { cookie: adminCookie1 })).status).toBe(200);
    expect((await apiCall(env, '/api/auth/session', { cookie: adminCookie2 })).status).toBe(401);

    // 7. DELETE /api/admin/users/:id blocks self/admin deletion and deletes normal users + sessions
    const selfDel = await apiCall(env, `/api/admin/users/${adminMe.user.id}`, {
      method: 'DELETE',
      cookie: adminCookie1,
    });
    expect(selfDel.status).toBe(400);

    const userReg = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Disposable User',
        email: 'disposable@example.com',
        mobile: '+8801799001122',
        password: 'DisposablePassword1',
        confirmPassword: 'DisposablePassword1',
      },
    });
    expect(userReg.status).toBe(201);
    const userCookie = extractSessionCookie(userReg)!;
    const userId = ((await userReg.json()) as { user: { id: string } }).user.id;

    // Normal user cannot call security or delete endpoints
    expect((await apiCall(env, '/api/admin/security', { cookie: userCookie })).status).toBe(403);
    expect(
      (await apiCall(env, `/api/admin/users/${userId}`, { method: 'DELETE', cookie: userCookie })).status
    ).toBe(403);

    const delOk = await apiCall(env, `/api/admin/users/${userId}`, {
      method: 'DELETE',
      cookie: adminCookie1,
    });
    expect(delOk.status).toBe(200);
    expect(raw.query(`SELECT id FROM users WHERE id = ?`).get(userId)).toBeNull();
    expect((await apiCall(env, '/api/auth/session', { cookie: userCookie })).status).toBe(401);
  });

  it('keeps sessions alive across Bearer-only chunk uploads, POST /api/auth/refresh, sliding expiry, CF-Visitor HTTPS, upload failures, and banner/post publishing', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const adminEmail = 'resilient-admin@test.local';
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: 'ResilientAdminPass#1',
      ADMIN_NAME: 'Resilient Admin',
    };

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

    // TEST 1: Normal user login returns HttpOnly cookie + in-memory sessionToken + expiresAt
    const userReg = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Creator One',
        email: 'creator1@example.com',
        mobile: '+8801710001122',
        password: 'CreatorPassword#1',
        confirmPassword: 'CreatorPassword#1',
      },
    });
    expect(userReg.status).toBe(201);
    const userLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: 'creator1@example.com', password: 'CreatorPassword#1' },
    });
    expect(userLogin.status).toBe(200);
    const userCookie = extractSessionCookie(userLogin)!;
    expect(userCookie).toBeTruthy();
    const userLoginData = (await userLogin.json()) as {
      user: { id: string; role: string };
      sessionToken: string;
      expiresAt: string;
    };
    expect(typeof userLoginData.sessionToken).toBe('string');
    expect(userLoginData.sessionToken.length).toBeGreaterThan(20);
    expect(Date.parse(userLoginData.expiresAt)).toBeGreaterThan(Date.now());

    // Verify CF-Visitor HTTPS detection emits Secure; SameSite=None; Partitioned even on HTTP origin
    const cfVisitorReq = new Request('http://pompomgroup.example/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'CF-Visitor': '{"scheme":"https"}',
      },
      body: JSON.stringify({
        method: 'email',
        identifier: 'creator1@example.com',
        password: 'CreatorPassword#1',
      }),
    });
    const cfVisitorRes = await handleApiRequest(cfVisitorReq, env);
    expect(cfVisitorRes.status).toBe(200);
    const cfCookieHeader = cfVisitorRes.headers.get('set-cookie') ?? '';
    expect(cfCookieHeader).toContain('Secure');
    expect(cfCookieHeader).toContain('SameSite=None');
    expect(cfCookieHeader).toContain('Partitioned');

    // TEST 2: Creator image upload works with Bearer-ONLY (no Cookie header, simulating mobile WebView/iframe dropping cookie on PUT)
    const creatorInit = await apiCall(env, '/api/media/init', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
      body: {
        assetType: 'thumbnail',
        fileName: 'bearer-only.png',
        mimeType: 'image/png',
        sizeBytes: pngBytes.byteLength,
      },
    });
    expect(creatorInit.status).toBe(201);
    const creatorAsset = (await creatorInit.json()) as { assetId: string; url: string };

    const bearerChunkRes = await handleApiRequest(
      new Request(`https://pompomgroup.example/api/media/${creatorAsset.assetId}/chunk/0`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${userLoginData.sessionToken}`,
          'X-Requested-With': 'XMLHttpRequest',
          'Content-Type': 'application/octet-stream',
        },
        body: pngBytes,
      }),
      env
    );
    expect(bearerChunkRes.status).toBe(200);

    const bearerCompleteRes = await apiCall(env, `/api/media/${creatorAsset.assetId}/complete`, {
      method: 'POST',
      bearer: userLoginData.sessionToken,
    });
    expect(bearerCompleteRes.status).toBe(200);

    // TEST 3: Creator publishes post using Bearer-only -> saved with approved status & valid image URL
    const creatorPostRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
      body: {
        titleEn: 'Bearer Upload Post',
        descriptionEn: 'Uploaded without cookie on PUT chunk',
        categorySlug: 'entertainment',
        creatorName: 'Creator One',
        thumbnailAssetId: creatorAsset.assetId,
        consentDeclared: true,
        publishStatus: 'approved',
      },
    });
    expect(creatorPostRes.status).toBe(201);
    const creatorPost = (await creatorPostRes.json()) as {
      video: { id: string; status: string; thumbnailUrl: string; assignedAdUrls: string[] };
    };
    expect(creatorPost.video.status).toBe('approved');
    expect(creatorPost.video.thumbnailUrl).toBe(`/api/media/${creatorAsset.assetId}`);
    expect(creatorPost.video.assignedAdUrls.length).toBe(5);

    // TEST 4 & TEST 5: Admin login, Bearer+Cookie admin image upload, admin post & banner upload
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: { method: 'email', identifier: adminEmail, password: 'ResilientAdminPass#1' },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin)!;
    const adminData = (await adminLogin.json()) as { sessionToken: string };

    // Normal user trying admin media endpoint gets 403 WITHOUT destroying their own session
    const forbiddenAdminUpload = await apiCall(env, '/api/admin/media/init', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
      body: { assetType: 'banner', fileName: 'nope.png', mimeType: 'image/png', sizeBytes: 10 },
    });
    expect(forbiddenAdminUpload.status).toBe(403);
    expect((await apiCall(env, '/api/auth/session', { cookie: userCookie })).status).toBe(200);

    // Admin uploads banner via Bearer token
    const bannerInit = await apiCall(env, '/api/admin/media/init', {
      method: 'POST',
      bearer: adminData.sessionToken,
      body: {
        assetType: 'banner',
        fileName: 'hero-banner.png',
        mimeType: 'image/png',
        sizeBytes: pngBytes.byteLength,
      },
    });
    expect(bannerInit.status).toBe(201);
    const bannerAsset = (await bannerInit.json()) as { assetId: string; url: string };
    const bannerChunk = await handleApiRequest(
      new Request(`https://pompomgroup.example/api/admin/media/${bannerAsset.assetId}/chunk/0`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${adminData.sessionToken}`,
          'Content-Type': 'application/octet-stream',
        },
        body: pngBytes,
      }),
      env
    );
    expect(bannerChunk.status).toBe(200);
    expect(
      (
        await apiCall(env, `/api/admin/media/${bannerAsset.assetId}/complete`, {
          method: 'POST',
          bearer: adminData.sessionToken,
        })
      ).status
    ).toBe(200);

    const saveBannerRes = await apiCall(env, '/api/admin/banners', {
      method: 'POST',
      bearer: adminData.sessionToken,
      body: {
        titleEn: 'Resilient Hero Banner',
        imageAssetId: bannerAsset.assetId,
        linkTo: '/browse',
        active: true,
      },
    });
    expect(saveBannerRes.status).toBe(201);
    const publicSettings = (await (await apiCall(env, '/api/settings')).json()) as {
      banners: Array<{ titleEn: string; imageUrl: string }>;
    };
    expect(publicSettings.banners.some((b) => b.titleEn === 'Resilient Hero Banner')).toBe(true);

    // Admin uploads post image & publishes via Bearer token
    const adminPostImgInit = await apiCall(env, '/api/admin/media/init', {
      method: 'POST',
      bearer: adminData.sessionToken,
      body: {
        assetType: 'thumbnail',
        fileName: 'admin-post.png',
        mimeType: 'image/png',
        sizeBytes: pngBytes.byteLength,
      },
    });
    expect(adminPostImgInit.status).toBe(201);
    const adminPostAsset = (await adminPostImgInit.json()) as { assetId: string };
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://pompomgroup.example/api/admin/media/${adminPostAsset.assetId}/chunk/0`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${adminData.sessionToken}`,
                'Content-Type': 'application/octet-stream',
              },
              body: pngBytes,
            }
          ),
          env
        )
      ).status
    ).toBe(200);
    expect(
      (
        await apiCall(env, `/api/admin/media/${adminPostAsset.assetId}/complete`, {
          method: 'POST',
          bearer: adminData.sessionToken,
        })
      ).status
    ).toBe(200);

    const adminPostRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      bearer: adminData.sessionToken,
      body: {
        titleEn: 'Admin Resilient Post',
        categorySlug: 'entertainment',
        thumbnailAssetId: adminPostAsset.assetId,
        consentDeclared: true,
        publishStatus: 'approved',
      },
    });
    expect(adminPostRes.status).toBe(201);

    // TEST 6: Page refresh (GET /api/auth/session) restores session & triggers sliding expiry when < 25 days left
    const oldExpires = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    raw.query(`UPDATE sessions SET expires_at = ? WHERE user_id = ?`).run(oldExpires, userLoginData.user.id);
    const refreshCheck = await apiCall(env, '/api/auth/session', { cookie: userCookie });
    expect(refreshCheck.status).toBe(200);
    const refreshCheckData = (await refreshCheck.json()) as {
      user: { id: string };
      sessionToken: string;
      expiresAt: string;
    };
    expect(refreshCheckData.user.id).toBe(userLoginData.user.id);
    expect(refreshCheckData.sessionToken).toBe(userLoginData.sessionToken);
    expect(Date.parse(refreshCheckData.expiresAt)).toBeGreaterThan(Date.parse(oldExpires));

    // TEST 7 & TEST 8: Explicit POST /api/auth/refresh extends session, re-emits cookie, and rejects bogus tokens
    const nearExpiry = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    raw.query(`UPDATE sessions SET expires_at = ? WHERE user_id = ?`).run(nearExpiry, userLoginData.user.id);
    const explicitRefresh = await apiCall(env, '/api/auth/refresh', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
    });
    expect(explicitRefresh.status).toBe(200);
    expect(explicitRefresh.headers.get('set-cookie')).toContain('HttpOnly');
    const refreshedPayload = (await explicitRefresh.json()) as {
      refreshed: boolean;
      expiresAt: string;
      sessionToken: string;
    };
    expect(refreshedPayload.refreshed).toBe(true);
    expect(refreshedPayload.sessionToken).toBe(userLoginData.sessionToken);
    expect(Date.parse(refreshedPayload.expiresAt)).toBeGreaterThan(Date.now() + 28 * 24 * 60 * 60 * 1000);

    const badRefresh = await apiCall(env, '/api/auth/refresh', {
      method: 'POST',
      bearer: 'invalid-revoked-session-token',
    });
    expect(badRefresh.status).toBe(401);
    expect(((await badRefresh.json()) as { code: string }).code).toBe('SESSION_EXPIRED');

    // TEST 9: Upload failures (400 missing asset, 409 duplicate asset) do NOT invalidate the session
    const badAsset = await apiCall(env, '/api/videos', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
      body: { titleEn: 'Bad Asset', consentDeclared: true, thumbnailAssetId: 'missing-id' },
    });
    expect(badAsset.status).toBe(400);

    const dupAsset = await apiCall(env, '/api/videos', {
      method: 'POST',
      bearer: userLoginData.sessionToken,
      body: { titleEn: 'Dup Asset', consentDeclared: true, thumbnailAssetId: creatorAsset.assetId },
    });
    expect(dupAsset.status).toBe(409);

    // Session MUST still be valid after upload errors
    expect((await apiCall(env, '/api/auth/session', { cookie: userCookie })).status).toBe(200);
    expect((await apiCall(env, '/api/auth/session', { bearer: userLoginData.sessionToken })).status).toBe(200);

    // TEST 10: Public post visibility for unauthenticated visitors and another account
    const publicVideos = (await (await apiCall(env, '/api/videos')).json()) as {
      videos: Array<{ id: string; titleEn: string }>;
    };
    expect(publicVideos.videos.some((v) => v.titleEn === 'Bearer Upload Post')).toBe(true);
    expect(publicVideos.videos.some((v) => v.titleEn === 'Admin Resilient Post')).toBe(true);

    // Logout with both Cookie and Bearer clears both session hashes cleanly
    const dualLogout = await apiCall(env, '/api/auth/logout', {
      method: 'POST',
      cookie: adminCookie,
      bearer: adminData.sessionToken,
    });
    expect(dualLogout.status).toBe(200);
    expect((await apiCall(env, '/api/auth/session', { cookie: adminCookie })).status).toBe(401);
    expect((await apiCall(env, '/api/auth/session', { bearer: adminData.sessionToken })).status).toBe(401);
  });

  it('enforces adaptive SameSite cookies, idempotent upload completion retries, banner asset validation, sequential uploads, and standardized auth error codes', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const adminEmail = 'adaptive-admin@test.local';
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: 'AdaptiveAdminPass#1',
      ADMIN_NAME: 'Adaptive Owner',
    };
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);

    // 1. Register user via same-origin HTTPS -> receives HttpOnly; Secure; SameSite=Lax (no SameSite=None)
    const regSameOrigin = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      extraHeaders: { 'Sec-Fetch-Site': 'same-origin' },
      body: {
        fullName: 'Adaptive Creator',
        email: 'adaptive-user@example.com',
        mobile: '+8801744556677',
        password: 'AdaptiveUserPass#1',
        confirmPassword: 'AdaptiveUserPass#1',
      },
    });
    expect(regSameOrigin.status).toBe(201);
    const sameOriginCookieHdr = regSameOrigin.headers.get('set-cookie') ?? '';
    expect(sameOriginCookieHdr).toContain('HttpOnly');
    expect(sameOriginCookieHdr).toContain('Secure');
    expect(sameOriginCookieHdr).toContain('SameSite=Lax');
    expect(sameOriginCookieHdr).not.toContain('SameSite=None');
    const userCookie = extractSessionCookie(regSameOrigin)!;

    // 2. Mobile+password login with cross-site Fetch Metadata -> receives SameSite=None; Secure; Partitioned
    const mobileCrossSite = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      extraHeaders: { 'Sec-Fetch-Site': 'cross-site' },
      body: {
        method: 'mobile',
        identifier: '+8801744556677',
        password: 'AdaptiveUserPass#1',
      },
    });
    expect(mobileCrossSite.status).toBe(200);
    const crossSiteCookieHdr = mobileCrossSite.headers.get('set-cookie') ?? '';
    expect(crossSiteCookieHdr).toContain('SameSite=None');
    expect(crossSiteCookieHdr).toContain('Secure');
    expect(crossSiteCookieHdr).toContain('Partitioned');
    const mobileCookie = extractSessionCookie(mobileCrossSite)!;

    // 3. Page refresh (GET /api/auth/session) on same-origin always re-emits upgraded SameSite=Lax cookie
    const refreshedSession = await apiCall(env, '/api/auth/session', {
      cookie: mobileCookie,
      extraHeaders: { 'Sec-Fetch-Site': 'same-origin' },
    });
    expect(refreshedSession.status).toBe(200);
    const upgradedCookieHdr = refreshedSession.headers.get('set-cookie') ?? '';
    expect(upgradedCookieHdr).toContain('SameSite=Lax');
    expect(upgradedCookieHdr).toContain('Secure');

    // 4. Standardized AUTH_REQUIRED vs SESSION_EXPIRED on /api/user/* routes
    const unauthLib = await apiCall(env, '/api/user/library');
    expect(unauthLib.status).toBe(401);
    expect(((await unauthLib.json()) as { code: string }).code).toBe('AUTH_REQUIRED');

    const expiredProfile = await apiCall(env, '/api/user/profile', {
      method: 'PATCH',
      bearer: 'expired-or-revoked-token-xyz',
      body: { fullName: 'Nope', mobile: '+8801744556677' },
    });
    expect(expiredProfile.status).toBe(401);
    expect(((await expiredProfile.json()) as { code: string }).code).toBe('SESSION_EXPIRED');

    // 5. Multiple sequential image uploads + idempotent /complete retry (creator scope)
    const uploadedIds: string[] = [];
    for (let idx = 0; idx < 2; idx++) {
      const init = await apiCall(env, '/api/media/init', {
        method: 'POST',
        cookie: userCookie,
        body: {
          assetType: 'thumbnail',
          fileName: `seq-${idx}.png`,
          mimeType: 'image/png',
          sizeBytes: pngBytes.byteLength,
        },
      });
      expect(init.status).toBe(201);
      const { assetId } = (await init.json()) as { assetId: string };

      const chunkRes = await handleApiRequest(
        new Request(`https://pompomgroup.example/api/media/${assetId}/chunk/0`, {
          method: 'PUT',
          headers: {
            'X-Requested-With': 'XMLHttpRequest',
            Cookie: userCookie,
            'Content-Type': 'application/octet-stream',
          },
          body: pngBytes,
        }),
        env
      );
      expect(chunkRes.status).toBe(200);

      // Complete twice to verify idempotent retry after simulated dropped response
      const complete1 = await apiCall(env, `/api/media/${assetId}/complete`, {
        method: 'POST',
        cookie: userCookie,
      });
      expect(complete1.status).toBe(200);
      const complete2 = await apiCall(env, `/api/media/${assetId}/complete`, {
        method: 'POST',
        cookie: userCookie,
      });
      expect(complete2.status).toBe(200);
      expect(((await complete2.json()) as { asset: { id: string } }).asset.id).toBe(assetId);
      uploadedIds.push(assetId);
    }

    // Publish first uploaded image post and confirm it is publicly visible
    const postRes = await apiCall(env, '/api/videos', {
      method: 'POST',
      cookie: userCookie,
      body: {
        titleEn: 'Sequential Upload Post',
        categorySlug: 'entertainment',
        creatorName: 'Adaptive Creator',
        thumbnailAssetId: uploadedIds[0],
        consentDeclared: true,
        publishStatus: 'approved',
      },
    });
    expect(postRes.status).toBe(201);
    const pubList = (await (await apiCall(env, '/api/videos')).json()) as {
      videos: Array<{ titleEn: string }>;
    };
    expect(pubList.videos.some((v) => v.titleEn === 'Sequential Upload Post')).toBe(true);

    // 6. Admin login, idempotent admin /complete retry, and banner asset readiness check
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      extraHeaders: { 'Sec-Fetch-Site': 'same-origin' },
      body: { method: 'email', identifier: adminEmail, password: 'AdaptiveAdminPass#1' },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin)!;

    // Missing imageAssetId must be rejected with 400
    const badBanner = await apiCall(env, '/api/admin/banners', {
      method: 'POST',
      cookie: adminCookie,
      body: { titleEn: 'Broken Banner', imageAssetId: 'nonexistent-asset-id', linkTo: '/browse' },
    });
    expect(badBanner.status).toBe(400);

    // Unready ('uploading') imageAssetId must be rejected with 400
    const unreadyInit = await apiCall(env, '/api/admin/media/init', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        assetType: 'banner',
        fileName: 'unready.png',
        mimeType: 'image/png',
        sizeBytes: pngBytes.byteLength,
      },
    });
    expect(unreadyInit.status).toBe(201);
    const unreadyId = ((await unreadyInit.json()) as { assetId: string }).assetId;
    const unreadyBanner = await apiCall(env, '/api/admin/banners', {
      method: 'POST',
      cookie: adminCookie,
      body: { titleEn: 'Unready Banner', imageAssetId: unreadyId, linkTo: '/browse' },
    });
    expect(unreadyBanner.status).toBe(400);

    // Finish uploading unready banner, retry complete twice, then save banner successfully
    const bannerChunk = await handleApiRequest(
      new Request(`https://pompomgroup.example/api/admin/media/${unreadyId}/chunk/0`, {
        method: 'PUT',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Cookie: adminCookie,
          'Content-Type': 'application/octet-stream',
        },
        body: pngBytes,
      }),
      env
    );
    expect(bannerChunk.status).toBe(200);
    expect(
      (await apiCall(env, `/api/admin/media/${unreadyId}/complete`, { method: 'POST', cookie: adminCookie })).status
    ).toBe(200);
    expect(
      (await apiCall(env, `/api/admin/media/${unreadyId}/complete`, { method: 'POST', cookie: adminCookie })).status
    ).toBe(200);
    const validBanner = await apiCall(env, '/api/admin/banners', {
      method: 'POST',
      cookie: adminCookie,
      body: { titleEn: 'Validated Banner', imageAssetId: unreadyId, linkTo: '/browse', active: true },
    });
    expect(validBanner.status).toBe(201);

    // 7. Existing user remains intact and accessible in D1
    const existingRow = raw
      .query(`SELECT id, email, role FROM users WHERE email = ?`)
      .get('adaptive-user@example.com') as { id: string; email: string; role: string } | null;
    expect(existingRow).not.toBeNull();
    expect(existingRow?.role).toBe('user');
  });
});
