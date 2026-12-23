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

  it('supports one-time first-run admin setup, locks out repeats, and persists HttpOnly cookie session', async () => {
    const { db, raw } = createSqliteD1Adapter(schemaSql);
    const env: WorkerEnv = { DB: db };

    // 1. Fresh DB allows one-time admin claim
    const statusRes1 = await apiCall(env, '/api/auth/admin-setup-status');
    expect(statusRes1.status).toBe(200);
    const status1 = (await statusRes1.json()) as { canClaimAdmin: boolean; hasAdminAccount: boolean };
    expect(status1.canClaimAdmin).toBe(true);
    expect(status1.hasAdminAccount).toBe(false);

    // 2. Claim admin account
    const setupRes = await apiCall(env, '/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Site Owner',
        email: 'owner@pompomgroup.example',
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
    expect(setupData.user.email).toBe('owner@pompomgroup.example');

    // Password is stored as PBKDF2-SHA256 hash, never plaintext
    const storedAdmin = raw
      .query(`SELECT password_hash FROM users WHERE email = ?`)
      .get('owner@pompomgroup.example') as { password_hash: string };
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

  it('supports ADMIN_EMAIL / ADMIN_PASSWORD Worker secrets and reserves admin email from public registration', async () => {
    const { db } = createSqliteD1Adapter(schemaSql);
    const env: WorkerEnv = {
      DB: db,
      ADMIN_EMAIL: 'chief@pompomgroup.example',
      ADMIN_PASSWORD: 'SecretAdminPassword#99',
      ADMIN_NAME: 'POM POM Chief Admin',
    };

    // Public claim is disabled when secrets are configured
    const statusRes = await apiCall(env, '/api/auth/admin-setup-status');
    const status = (await statusRes.json()) as {
      envAdminConfigured: boolean;
      canClaimAdmin: boolean;
    };
    expect(status.envAdminConfigured).toBe(true);
    expect(status.canClaimAdmin).toBe(false);

    // Registering a normal user with the admin email is blocked (409)
    const hijackRes = await apiCall(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Hijack Attempt',
        email: 'chief@pompomgroup.example',
        mobile: '0000000000',
        password: 'OtherPassword123',
        confirmPassword: 'OtherPassword123',
      },
    });
    expect(hijackRes.status).toBe(409);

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

    // Admin login with wrong password fails
    const wrongAdmin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: 'chief@pompomgroup.example',
        password: 'WrongPassword',
      },
    });
    expect(wrongAdmin.status).toBe(401);

    // Admin login with secret password succeeds cleanly despite 0000000000 being taken
    const adminLogin = await apiCall(env, '/api/auth/login', {
      method: 'POST',
      body: {
        method: 'email',
        identifier: 'chief@pompomgroup.example',
        password: 'SecretAdminPassword#99',
      },
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractSessionCookie(adminLogin);
    const adminData = (await adminLogin.json()) as { user: { role: string } };
    expect(adminData.user.role).toBe('admin');

    const usersRes = await apiCall(env, '/api/admin/users', { cookie: adminCookie });
    expect(usersRes.status).toBe(200);
    const usersPayload = (await usersRes.json()) as { users: Array<{ email: string }> };
    expect(usersPayload.users.length).toBe(2);
  });
});
