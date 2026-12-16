// A binding's sockets and pending work belong to the request that opened them.
// Share only a completed startup check within this isolate.
export function databaseGate() {
  let verified = false;
  return async (check: () => Promise<void>) => {
    if (verified) return;
    await check();
    verified = true;
  };
}
