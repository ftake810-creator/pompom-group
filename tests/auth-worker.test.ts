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
  init: { method?: string; body?: unknown; cookie?: string | null; origin?: string } = {}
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
  if (init.origin) {
    headers.set('Origin', init.origin);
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
    expect(setCookieHeader).toContain('SameSite=Lax');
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
});
