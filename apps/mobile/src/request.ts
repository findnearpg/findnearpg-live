export class RequestTimeout extends Error {}

// Keep cancellation active while reading the body as well as waiting for headers.
// A cancelled screen must not report a timeout or start another write.
export async function requestText(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const caller = init.signal;
  if (caller?.aborted) cancel();
  else caller?.addEventListener('abort', cancel);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    cancel();
  }, timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await response.text();
    return { response, text };
  } catch (error) {
    if (timedOut && !caller?.aborted) throw new RequestTimeout();
    throw error;
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', cancel);
  }
}
