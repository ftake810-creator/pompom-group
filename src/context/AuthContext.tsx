import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { API_CONFIG } from '../services/apiConfig';
import {
  ApiRequestError,
  ApiUnavailableError,
  apiRequest,
  attemptSessionRefresh,
  registerSessionRefreshedHandler,
  registerUnauthorizedHandler,
  setLastSessionVerifiedAt,
  setSessionToken,
} from '../services/apiClient';
import type { UserProfile, UserRole } from '../types';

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
  confirmPassword: string;
}

interface AuthResponse {
  user: UserProfile;
  sessionToken?: string;
  expiresAt?: string;
}

interface AdminSetupStatusResponse {
  envAdminConfigured: boolean;
  hasAdminAccount: boolean;
  canClaimAdmin: boolean;
}

interface AuthResult {
  ok: boolean;
  role?: UserRole;
  error?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  /** True ONLY when the backend Worker explicitly verified role === 'admin' from D1/secrets. */
  isAdmin: boolean;
  sessionChecking: boolean;
  sessionExpired: boolean;
  sessionNotice: string | null;
  authLoading: boolean;
  authError: string | null;
  /** True ONLY when the backend reports one-time admin initialization is permitted. */
  canClaimAdmin: boolean;
  clearAuthError: () => void;
  clearSessionNotice: () => void;
  refreshSession: (options?: { background?: boolean }) => Promise<void>;
  checkAdminSetupStatus: () => Promise<void>;
  login: (creds: LoginCredentials) => Promise<AuthResult>;
  register: (payload: RegisterPayload) => Promise<AuthResult>;
  setupAdmin: (payload: RegisterPayload) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfile: (patch: { fullName: string; mobile: string }) => Promise<AuthResult>;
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
    purchasedVideoIds: Array.isArray(serverUser.purchasedVideoIds) ? serverUser.purchasedVideoIds : [],
    subscribedChannelIds: Array.isArray(serverUser.subscribedChannelIds)
      ? serverUser.subscribedChannelIds
      : [],
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [canClaimAdmin, setCanClaimAdmin] = useState(false);

  const userRef = useRef<UserProfile | null>(null);
  const lastVerifiedAtRef = useRef<number>(0);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearAuthError = () => setAuthError(null);
  const clearSessionNotice = () => {
    setSessionExpired(false);
    setSessionNotice(null);
  };

  const checkAdminSetupStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AdminSetupStatusResponse>(
        API_CONFIG.endpoints.auth.adminSetupStatus,
        { method: 'GET' }
      );
      setCanClaimAdmin(Boolean(status?.canClaimAdmin));
    } catch {
      setCanClaimAdmin(false);
    }
  }, []);

  /**
   * Restores the authenticated session from the Cloudflare Worker + D1 database
   * across refreshes and navigation without ever auto-logging out on transient errors.
   */
  const refreshSession = useCallback(async (options?: { background?: boolean }) => {
    const isBackground = Boolean(options?.background);
    if (!isBackground) {
      setSessionChecking(true);
    }
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.me, {
        method: 'GET',
      });
      if (data?.user) {
        if (data.sessionToken) {
          setSessionToken(data.sessionToken);
        }
        setUser(normalizeServerUser(data.user));
        const now = Date.now();
        lastVerifiedAtRef.current = now;
        setLastSessionVerifiedAt(now);
        setSessionExpired(false);
        setSessionNotice(null);
      } else {
        setSessionToken(null);
        setLastSessionVerifiedAt(0);
        setUser(null);
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setSessionToken(null);
        setUser(null);
        if (err.code === 'SESSION_EXPIRED') {
          setSessionExpired(true);
          setSessionNotice('Your session expired. Please sign in again to continue.');
        }
      } else if (err instanceof ApiUnavailableError) {
        // Keep current in-memory user when Worker is temporarily unreachable.
        if (!isBackground) {
          setSessionNotice(
            'Unable to reach the authentication server right now. Check your connection or Worker deployment.'
          );
        }
      }
      // On 5xx / transient errors, DO NOT wipe the active logged-in user!
    } finally {
      if (!isBackground) {
        setSessionChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler((code, message) => {
      if (userRef.current) {
        setUser(null);
        lastVerifiedAtRef.current = 0;
        setLastSessionVerifiedAt(0);
        setSessionExpired(true);
        const normalized = (message || '').trim().toLowerCase();
        const isGenericAuthReq =
          !normalized || normalized === 'authentication required.' || normalized === 'authentication required';
        setSessionNotice(
          code === 'SESSION_EXPIRED' || isGenericAuthReq
            ? 'Your session has expired. Please sign in again.'
            : message
        );
      }
    });

    registerSessionRefreshedHandler((refreshedUser) => {
      setUser(normalizeServerUser(refreshedUser));
      const now = Date.now();
      lastVerifiedAtRef.current = now;
      setLastSessionVerifiedAt(now);
      setSessionExpired(false);
      setSessionNotice(null);
    });

    return () => {
      registerUnauthorizedHandler(null);
      registerSessionRefreshedHandler(null);
    };
  }, []);

  useEffect(() => {
    void refreshSession();
    void checkAdminSetupStatus();
  }, [refreshSession, checkAdminSetupStatus]);

  // Keep active long-lived tabs silently refreshed on return/reconnect
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!userRef.current) return;
      if (Date.now() - lastVerifiedAtRef.current < 15 * 60 * 1000) return;
      void attemptSessionRefresh();
    };
    const onOnline = () => {
      if (!userRef.current) return;
      if (Date.now() - lastVerifiedAtRef.current < 5 * 60 * 1000) return;
      void attemptSessionRefresh();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const login = async (creds: LoginCredentials): Promise<AuthResult> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.login, {
        method: 'POST',
        body: {
          method: creds.method,
          identifier: creds.identifier.trim(),
          password: creds.password,
        },
      });
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
      }
      const verifiedUser = normalizeServerUser(data.user);
      setUser(verifiedUser);
      const now = Date.now();
      lastVerifiedAtRef.current = now;
      setLastSessionVerifiedAt(now);
      setCanClaimAdmin(false);
      setSessionExpired(false);
      setSessionNotice(null);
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

  const register = async (payload: RegisterPayload): Promise<AuthResult> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.register, {
        method: 'POST',
        body: {
          fullName: payload.fullName.trim(),
          email: payload.email.trim(),
          mobile: payload.mobile.trim(),
          password: payload.password,
          confirmPassword: payload.confirmPassword,
        },
      });
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
      }
      const verifiedUser = normalizeServerUser(data.user);
      setUser(verifiedUser);
      const now = Date.now();
      lastVerifiedAtRef.current = now;
      setLastSessionVerifiedAt(now);
      setSessionExpired(false);
      setSessionNotice(null);
      return { ok: true, role: verifiedUser.role };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const setupAdmin = async (payload: RegisterPayload): Promise<AuthResult> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.auth.setupAdmin, {
        method: 'POST',
        body: {
          fullName: payload.fullName.trim(),
          email: payload.email.trim(),
          mobile: payload.mobile.trim(),
          password: payload.password,
          confirmPassword: payload.confirmPassword,
        },
      });
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
      }
      const verifiedUser = normalizeServerUser(data.user);
      setUser(verifiedUser);
      const now = Date.now();
      lastVerifiedAtRef.current = now;
      setLastSessionVerifiedAt(now);
      setCanClaimAdmin(false);
      setSessionExpired(false);
      setSessionNotice(null);
      return { ok: true, role: verifiedUser.role };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete admin setup.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiRequest(API_CONFIG.endpoints.auth.logout, { method: 'POST' });
    } catch {
      // Clear local state regardless of network errors
    } finally {
      setSessionToken(null);
      setUser(null);
      lastVerifiedAtRef.current = 0;
      setLastSessionVerifiedAt(0);
      setAuthError(null);
      setSessionExpired(false);
      setSessionNotice(null);
    }
  };

  const updateProfile = async (patch: { fullName: string; mobile: string }): Promise<AuthResult> => {
    setAuthLoading(true);
    try {
      const data = await apiRequest<AuthResponse>(API_CONFIG.endpoints.user.profile, {
        method: 'PATCH',
        body: {
          fullName: patch.fullName.trim(),
          mobile: patch.mobile.trim(),
        },
      });
      if (data?.user) {
        const verifiedUser = normalizeServerUser(data.user);
        setUser(verifiedUser);
        return { ok: true, role: verifiedUser.role };
      }
      return { ok: false, error: 'Profile update returned empty user.' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unable to update profile.' };
    } finally {
      setAuthLoading(false);
    }
  };

  const isAdmin = Boolean(user && user.verifiedByBackend === true && user.role === 'admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isAdmin,
        sessionChecking,
        sessionExpired,
        sessionNotice,
        authLoading,
        authError,
        canClaimAdmin,
        clearAuthError,
        clearSessionNotice,
        refreshSession,
        checkAdminSetupStatus,
        login,
        register,
        setupAdmin,
        logout,
        updateProfile,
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
