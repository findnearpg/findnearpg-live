import type { AuthUser } from '@findnearpg/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { clearBookingDraft } from './pending-action';
import { ApiError, endpoints, setUnauthorizedHandler, type AccountDeletionResult, type SessionPayload } from './api';
import { clearSessionValue, readSessionValue, writeSessionValue } from './session-store';
import { allowedPage, audience } from './portal';

function checkAudience(user: AuthUser) {
  if (user.role !== audience) throw new ApiError('Use the app for your account type.', 401, 'unauthorized');
}

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  ready: boolean;
  signIn: (email: string, password: string, googleChallenge?: string) => Promise<AuthUser>;
  signUp: (input: {
    email: string;
    fullName: string;
    password: string;
    role: 'tenant' | 'owner';
  }) => Promise<{ email: string; next: string }>;
  verify: (email: string, code: string) => Promise<AuthUser>;
  recover: (email: string, code: string, password: string, googleChallenge?: string) => Promise<AuthUser>;
  acceptSession: (session: SessionPayload) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<AccountDeletionResult>;
  checkAccountDeletion: (requestId: string) => Promise<AccountDeletionResult>;
  refresh: () => Promise<void>;
  /** True when the server rejected the stored session and it was dropped. */
  expired: boolean;
  dismissExpired: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);

  const persist = useCallback(async (session: SessionPayload) => {
    checkAudience(session.user);
    await writeSessionValue(JSON.stringify({ token: session.token }));
    setToken(session.token);
    setUser(session.user);
    setExpired(false);
  }, []);

  const clear = useCallback(async () => {
    await clearSessionValue();
    setToken(null);
    setUser(null);
  }, []);

  const activeToken = useRef<string | null>(null);
  useEffect(() => {
    activeToken.current = token;
    setUnauthorizedHandler((rejected) => {
      if (rejected !== activeToken.current) return;
      setExpired(true);
      void clear();
    });
    return () => setUnauthorizedHandler(null);
  }, [clear, token]);

  const dismissExpired = useCallback(() => setExpired(false), []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await readSessionValue();
        if (!stored) return;
        const parsed = JSON.parse(stored) as { token?: string; user?: AuthUser };
        if (!parsed.token) {
          await clearSessionValue();
          return;
        }
        if (!active) return;
        const fresh = await endpoints.me(parsed.token);
        checkAudience(fresh.user);
        if (active) {
          setToken(parsed.token);
          setUser(fresh.user);
        }
      } catch (error) {
        if (error instanceof SyntaxError || (error instanceof ApiError && error.status === 401)) {
          await clearSessionValue().catch(() => undefined);
          if (active) setExpired(true);
        }
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string, googleChallenge?: string) => {
      const session = await endpoints.signIn(email, password, googleChallenge);
      await persist(session);
      return session.user;
    },
    [persist],
  );

  const signUp = useCallback(
    async (input: { email: string; fullName: string; password: string; role: 'tenant' | 'owner' }) => {
      const result = await endpoints.signUp(input);
      return { email: result.email, next: result.next };
    },
    [],
  );

  const verify = useCallback(
    async (email: string, code: string) => {
      const session = await endpoints.verifyOtp(email, code);
      await persist(session);
      return session.user;
    },
    [persist],
  );

  const recover = useCallback(
    async (email: string, code: string, password: string, googleChallenge?: string) => {
      const session = await endpoints.recover(email, code, password, googleChallenge);
      await persist(session);
      return session.user;
    },
    [persist],
  );

  const signOut = useCallback(async () => {
    // An HttpOnly cookie can only be expired by the server. Keep the user
    // signed in and let them retry when the browser is offline.
    if (token === 'cookie') await endpoints.logout(token);
    clearBookingDraft();
    await clear();
    if (token && token !== 'cookie') await endpoints.logout(token).catch(() => undefined);
  }, [clear, token]);

  const deleteAccount = useCallback(async (password: string) => {
    if (!token) throw new ApiError('Sign in again to delete your account.', 401, 'unauthorized');
    const result = await endpoints.deleteAccount(token, password);
    clearBookingDraft();
    await clear();
    setExpired(false);
    return result;
  }, [clear, token]);

  const checkAccountDeletion = useCallback((requestId: string) =>
    endpoints.accountDeletionStatus(requestId), []);

  const refresh = useCallback(async () => {
    if (!token) return;
    const fresh = await endpoints.me(token);
    checkAudience(fresh.user);
    setUser(fresh.user);
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      ready,
      signIn,
      signUp,
      verify,
      recover,
      acceptSession: persist,
      signOut,
      deleteAccount,
      checkAccountDeletion,
      refresh,
      expired,
      dismissExpired,
    }),
    [
      user,
      token,
      ready,
      signIn,
      signUp,
      verify,
      recover,
      persist,
      signOut,
      deleteAccount,
      checkAccountDeletion,
      refresh,
      expired,
      dismissExpired,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function returnPath(value: unknown) {
  return typeof value === 'string' && /^\/(?:[a-zA-Z0-9_-]+\/?)*$/.test(value) &&
    !value.startsWith('/auth/') && allowedPage(value) ? value : null;
}

/** Builds the sign-in route that returns the user to the action they started. */
export function signInPath(next: string, reason?: 'expired' | 'signed_out'): string {
  const base = `/auth/sign-in?next=${encodeURIComponent(next)}`;
  return reason ? `${base}&reason=${reason}` : base;
}
