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

export interface R2ObjectBody {
  body: ReadableStream<Uint8Array> | null;
  size: number;
  httpMetadata?: { contentType?: string };
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array> | string | Blob | null,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(
    key: string,
    options?: { range?: { offset?: number; length?: number } }
  ): Promise<R2ObjectBody | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Optional Cloudflare R2 bucket binding for large video/media object storage */
  MEDIA_BUCKET?: R2Bucket;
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
  can_upload?: number;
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
  canUpload?: boolean;
  joinedAt: string;
  membershipPlanId?: string;
  membershipExpiresAt?: string;
  verifiedByBackend: boolean;
  purchasedVideoIds: string[];
  subscribedChannelIds: string[];
}
