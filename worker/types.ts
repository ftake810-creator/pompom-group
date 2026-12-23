export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Optional server-side secrets configured via `wrangler secret put` */
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_NAME?: string;
  ADMIN_MOBILE?: string;
  /** Optional comma-separated extra allowed origins for cross-origin preview calls */
  ALLOWED_ORIGINS?: string;
}

export type UserRole = 'user' | 'creator' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'pending';

export interface DbUserRow {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  password_hash: string;
  role: UserRole;
  status: AccountStatus;
  avatar_tone: string;
  membership_plan_id: string | null;
  membership_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicUserPayload {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  avatarTone: string;
  role: UserRole;
  status: AccountStatus;
  joinedAt: string;
  membershipPlanId?: string;
  membershipExpiresAt?: string;
  verifiedByBackend: boolean;
  purchasedVideoIds: string[];
  subscribedChannelIds: string[];
}
