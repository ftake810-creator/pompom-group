import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_CONFIG } from '../services/apiConfig';
import { apiRequest, setAccessToken } from '../services/apiClient';
import { DEMO_USERS } from '../services/demoData';
import type { UserProfile, UserRole } from '../types';

export type PreviewableRole = 'user' | 'creator';

interface LoginCredentials {
  method: 'email' | 'mobile';
  identifier: string;
  password: string;
}

interface RegisterPayload {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
}

interface AuthResponse {
  user: UserProfile;
  accessToken?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  /** True ONLY when the backend Worker explicitly verified an administrator session. */
  isAdmin: boolean;
  isPreviewSession: boolean;
  sessionChecking: boolean;
  authLoading: boolean;
  authError: string | null;
  isWorkerConfigured: boolean;
  clearAuthError: () => void;
  refreshSession: () => Promise<void>;
  login: (creds: LoginCredentials) => Promise<{ ok: boolean; role?: UserRole; error?: string }>;
  register: (payload: RegisterPayload) => Promise<{ ok: boolean; role?: UserRole; error?: string }>;
  logout: () => Promise<void>;
  /**
   * Non-privileged UI preview switcher for inspecting User or Creator layouts
   * when VITE_API_BASE_URL is not configured.
   * Admin role preview is strictly disabled so frontend state can never grant admin access.
   */
  enterPreviewRole: (role: PreviewableRole) => void;
  updateCurrentUser: (patch: Partial<UserProfile>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Normalizes a server-returned user payload without ever granting admin
 * privileges based on email strings or client-side flags.
 */
function normalizeServerUser(serverUser: UserProfile): UserProfile {
  const safeRole: UserRole =
    serverUser.role === 'admin' || serverUser.role === 'creator' ? serverUser.role : 'user';
  return {
    ...serverUser,
    role: safeRole,
    verifiedByBackend: true,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isPreviewSession, setIsPreviewSession] = useState(false);
  const [sessionChecking, setSessionChecking] = useState<boolean>(API_CONFIG.isConfigured);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);

  /**
   * Restores the authenticated session from the existing DIGITAL HUB BD
   * Cloudflare Worker after browser refresh, strictly trusting the server role.
   */
  const refreshSession = useCallback(async () => {
    if (!API_CONFIG.isConfigured) {
      setSessionChecking(false);
      return;
    }

    setSessionChecking(true);
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.me, {
        method: 'GET',
      });

      if (data?.user) {
        if (data.accessToken) {
          setAccessToken(data.accessToken);
        }
        setUser(normalizeServerUser(data.user));
        setIsPreviewSession(false);
      } else {
        setAccessToken(null);
        setUser(null);
        setIsPreviewSession(false);
      }
    } catch {
      // Unauthenticated or expired session — clear state cleanly
      setAccessToken(null);
      setUser(null);
      setIsPreviewSession(false);
    } finally {
      setSessionChecking(false);
    }
  }, []);

  useEffect(() => {
    if (API_CONFIG.isConfigured) {
      void refreshSession();
    }
  }, [refreshSession]);

  const login = async (
    creds: LoginCredentials
  ): Promise<{ ok: boolean; role?: UserRole; error?: string }> => {
    setAuthLoading(true);
    setAuthError(null);

    try {
      if (!API_CONFIG.isConfigured) {
        // Never simulate live login or grant admin permissions purely from frontend email input.
        const msg =
          'Live authentication API (VITE_API_BASE_URL) is not connected. Connect the existing DIGITAL HUB BD Cloudflare Worker to authenticate accounts and verify administrator roles server-side.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.login, {
        method: 'POST',
        body: {
          method: creds.method,
          identifier: creds.identifier.trim(),
          password: creds.password,
        },
      });

      if (data.accessToken) {
        setAccessToken(data.accessToken);
      }

      const verifiedUser = normalizeServerUser(data.user);
      setUser(verifiedUser);
      setIsPreviewSession(false);
      return { ok: true, role: verifiedUser.role };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in. Please verify your credentials.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const register = async (
    payload: RegisterPayload
  ): Promise<{ ok: boolean; role?: UserRole; error?: string }> => {
    setAuthLoading(true);
    setAuthError(null);

    try {
      if (!API_CONFIG.isConfigured) {
        const msg =
          'Live registration API (VITE_API_BASE_URL) is not connected. Connect the existing DIGITAL HUB BD Cloudflare Worker to register new accounts safely.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      // Never send a role field from the client during registration.
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.register, {
        method: 'POST',
        body: {
          fullName: payload.fullName.trim(),
          email: payload.email.trim(),
          mobile: payload.mobile.trim(),
          password: payload.password,
        },
      });

      if (data.accessToken) {
        setAccessToken(data.accessToken);
      }

      const verifiedUser = normalizeServerUser(data.user);
      // Newly registered accounts must always receive normal user access on the server.
      setUser(verifiedUser);
      setIsPreviewSession(false);
      return { ok: true, role: verifiedUser.role };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    try {
      if (API_CONFIG.isConfigured && !isPreviewSession) {
        await apiRequest(API_CONFIG.endpoints.auth.logout, { method: 'POST' });
      }
    } catch {
      // Clear local session regardless of network errors
    } finally {
      setAccessToken(null);
      setUser(null);
      setIsPreviewSession(false);
      setAuthError(null);
    }
  };

  const enterPreviewRole = (role: PreviewableRole) => {
    const matched =
      role === 'creator'
        ? DEMO_USERS.find((u) => u.id === 'usr-2')
        : DEMO_USERS.find((u) => u.id === 'usr-5');

    if (matched) {
      // Strictly non-privileged preview profile — never admin, verifiedByBackend stays false.
      setAccessToken(null);
      setUser({
        ...matched,
        role: role === 'creator' ? 'creator' : 'user',
        verifiedByBackend: false,
      });
      setIsPreviewSession(true);
      setAuthError(null);
    }
  };

  const updateCurrentUser = (patch: Partial<UserProfile>) => {
    // Prevent client-side profile updates from mutating role or backend verification state.
    const { role: _ignoredRole, verifiedByBackend: _ignoredVerified, ...safePatch } = patch;
    setUser((prev) => (prev ? { ...prev, ...safePatch } : prev));
  };

  // Single authoritative frontend flag: only true when backend explicitly verified admin role.
  const isAdmin = Boolean(
    user && !isPreviewSession && user.verifiedByBackend === true && user.role === 'admin'
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isAdmin,
        isPreviewSession,
        sessionChecking,
        authLoading,
        authError,
        isWorkerConfigured: API_CONFIG.isConfigured,
        clearAuthError,
        refreshSession,
        login,
        register,
        logout,
        enterPreviewRole,
        updateCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
