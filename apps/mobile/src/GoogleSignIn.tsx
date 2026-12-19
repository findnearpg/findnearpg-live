import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ApiError, endpoints, type GoogleStart } from './api';
import { returnPath, useAuth } from './auth';
import { useQuery } from './hooks';
import { audience, nativeRole } from './portal';
import { colors, space } from './theme';
import { AppText, Button, Notice } from './ui';

const pendingKey = 'findnearpg.google.v1';
type Pending = Pick<GoogleStart, 'state' | 'verifier'> & { next: string | null };
type Callback = { params: URLSearchParams; pending: Pending };
const restart = () => new ApiError('Google sign-in expired. Please start again.', 400);

function googleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.99.66-2.25 1.05-3.72 1.05-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <Path fill="#FBBC05" d="M5.84 14.1a6.61 6.61 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <Path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.58 10.58 0 0 0 12 1 11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37z" />
    </Svg>
  );
}

async function launch(next: string | null, signal: AbortSignal): Promise<Callback | null> {
  const { url, verifier, state } = await endpoints.googleStart(signal);
  const target = new URL(url);
  if (target.origin !== 'https://accounts.google.com' || target.pathname !== '/o/oauth2/v2/auth' ||
      !/^[\w-]{43}$/.test(verifier) || !state || target.searchParams.get('state') !== state) throw restart();
  const pending = { verifier, state, next };
  if (!nativeRole) {
    window.sessionStorage.setItem(pendingKey, JSON.stringify(pending));
    window.location.assign(url);
    return null;
  }
  const { openAuthSessionAsync } = await import('expo-web-browser');
  const callback = nativeRole === 'owner' ? 'findnearpg-owner://google-auth' : 'findnearpg://google-auth';
  if (signal.aborted) return null;
  const result = await openAuthSessionAsync(url, callback);
  if (result.type !== 'success') return null;
  if (!result.url.startsWith(callback + '?')) throw restart();
  return { params: new URL(result.url).searchParams, pending };
}

function webReturn(params: URLSearchParams): Callback {
  // Never keep the authorization code in the address bar or in navigation history.
  window.history.replaceState(window.history.state, '', '/auth/sign-in');
  const stored = window.sessionStorage.getItem(pendingKey);
  window.sessionStorage.removeItem(pendingKey);
  if (!stored) throw restart();
  const pending: unknown = JSON.parse(stored);
  if (!pending || typeof pending !== 'object' || !('verifier' in pending) || typeof pending.verifier !== 'string' ||
      !('state' in pending) || typeof pending.state !== 'string') throw restart();
  return { params, pending: {
    state: pending.state, verifier: pending.verifier, next: 'next' in pending ? returnPath(pending.next) : null,
  } };
}

type Props = { next: string | null; disabled: boolean; busy: boolean; setBusy: (busy: boolean) => void;
  onAdminChallenge?: (email: string, challenge: string) => void };

export function GoogleSignIn({ next, disabled, busy, setBusy, onAdminChallenge }: Props) {
  const { acceptSession, ready } = useAuth();
  const router = useRouter();
  const status = useQuery(endpoints.googleStatus, []);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const run = useCallback(async (incoming?: URLSearchParams) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    try {
      const result = incoming ? webReturn(incoming) : await launch(next, signal);
      if (!result || signal.aborted) return;
      const { pending, params } = result;
      if (pending.state !== params.get('state')) throw restart();
      const code = params.get('code');
      if (params.has('error') || !code) throw new ApiError('Google sign-in was cancelled. You can try again.', 400);
      const session = await endpoints.googleFinish({ state: pending.state, verifier: pending.verifier, code }, signal);
      if (signal.aborted) return;
      if ('stepUpRequired' in session && audience === 'admin' && session.stepUpRequired &&
          typeof session.email === 'string' && session.email.includes('@') &&
          typeof session.challenge === 'string' && session.challenge.length > 20) {
        onAdminChallenge?.(session.email, session.challenge);
        return;
      }
      if (!('user' in session)) throw restart();
      if (session.user?.role !== audience || session.user.emailVerified !== true ||
          typeof session.user.id !== 'string' || typeof session.user.email !== 'string' ||
          typeof session.user.fullName !== 'string' || !(Date.parse(session.expiresAt) > Date.now()) ||
          (nativeRole ? !/^[\w-]{43}$/.test(session.token) : session.token !== 'cookie')) throw restart();
      await acceptSession(session);
      router.replace((pending.next ?? (audience === 'owner' ? '/owner' : '/account')) as never);
    } catch (caught) {
      if (!signal.aborted) setError(caught instanceof ApiError ? caught.message : 'Could not open Google sign-in. Try again or use email.');
    } finally {
      active.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }, [acceptSession, next, router, setBusy, onAdminChallenge]);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (nativeRole || !ready || window.location.pathname !== '/auth/sign-in') return;
    const query = new URLSearchParams(window.location.search);
    if (query.has('state') && (query.has('code') || query.has('error'))) void run(query);
  }, [ready, run]);

  if (!busy && !error && status.data?.enabled !== true) {
    return audience === 'admin' && !status.loading
      ? <Notice tone="warning">Administrator sign-in is unavailable. Ask the operator to check Google sign-in settings.</Notice>
      : null;
  }
  return (
    <View style={{ gap: space.sm }}>
      {status.data?.enabled === true || busy ? (
        <Button label={busy ? 'Signing in with Google…' : 'Continue with Google'} icon={googleMark()}
          variant="secondary" loading={busy} disabled={disabled || !ready} onPress={() => void run()} />
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {audience !== 'admin' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <AppText muted variant="caption">or use email</AppText>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>}
    </View>
  );
}
