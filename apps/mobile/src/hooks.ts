import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError, errorMessage } from './api';

/** Honours the OS "reduce motion" setting (and the web media query). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      setReduced(value);
    });

    let media: MediaQueryList | null = null;
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      media = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReduced(media.matches);
      media.addEventListener('change', onChange);
    }

    return () => {
      active = false;
      subscription.remove();
      media?.removeEventListener('change', onChange);
    };
  }, []);

  return reduced;
}

export function useLayoutWidth() {
  const { width } = useWindowDimensions();
  return {
    width,
    wide: width >= 768,
    desktop: width >= 1024,
    narrow: width <= 480,
  };
}

type QueryState<T> = { data: T | null; error: string | null; loading: boolean; failed: boolean };

/**
 * Small fetch helper: aborts on unmount, exposes reload, and reports auth
 * failures separately so screens can offer a sign-in path.
 */
export function useQuery<T>(run: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const runRef = useRef(run);
  runRef.current = run;
  const [state, setState] = useState<QueryState<T>>({
    data: null,
    error: null,
    loading: true,
    failed: false,
  });
  const [nonce, setNonce] = useState(0);
  const [focusCount, setFocusCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((current) => ({ ...current, loading: true, error: null, failed: false }));
    runRef
      .current(controller.signal)
      .then((data) => {
        if (active) setState({ data, error: null, loading: false, failed: false });
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        if (error instanceof Error && error.name === 'AbortError') return;
        setState({
          data: null,
          error: errorMessage(error),
          loading: false,
          failed: true,
        });
      });
    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce, focusCount]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  useFocusEffect(
    useCallback(() => {
      if (focusCount === 0) return;
      setFocusCount((value) => value + 1);
      return undefined;
    }, [focusCount]),
  );

  return { ...state, reload, isAuthError: state.error !== null && state.failed };
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/** Why an email code was rejected, so the screen can offer the right next step. */
export function codeFailure(error: unknown): 'expired' | 'wrong_code' | null {
  if (!(error instanceof ApiError)) return null;
  const reason = error.details?.reason;
  if (reason === 'expired' || reason === 'no_code') return 'expired';
  if (reason === 'wrong_code') return 'wrong_code';
  return null;
}

/** Counts down a resend window; `start` takes the server's seconds. */
export function useCooldown(): { seconds: number; start: (seconds: number) => void } {
  const [seconds, setSeconds] = useState(0);
  const running = seconds > 0;

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);

  const start = useCallback((value: number) => {
    setSeconds(Math.max(0, Math.ceil(value)));
  }, []);

  return { seconds, start };
}

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}
