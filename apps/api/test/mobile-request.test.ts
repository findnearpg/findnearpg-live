import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestText, RequestTimeout } from '../../mobile/src/request.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('mobile and web request deadlines', () => {
  it('reads a normal body and cleans up the deadline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response('{"ok":true}'));
    const result = await requestText('/api/health', {}, 30000);
    expect(result.text).toBe('{"ok":true}');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('bounds a stalled response body without repeating a write', async () => {
    vi.useFakeTimers();
    const send = vi.fn(async (_url: string, { signal }: RequestInit) => ({
      text: () => new Promise<string>((_, reject) =>
        signal?.addEventListener('abort', () => reject(signal.reason))),
    }));
    vi.stubGlobal('fetch', send);
    const result = requestText('/api/me/device', { method: 'POST' }, 30000);
    const check = expect(result).rejects.toBeInstanceOf(RequestTimeout);
    await vi.advanceTimersByTimeAsync(30000);
    await check;
    expect(send).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('preserves cancellation when navigating away before headers arrive', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason))));
    const caller = new AbortController();
    const result = requestText('/api/search', { signal: caller.signal }, 30000);
    caller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
  });
});
