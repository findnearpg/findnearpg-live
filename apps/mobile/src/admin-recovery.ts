// Keep the short-lived proof in this tab's memory, out of URLs and persistent storage.
let pending: { email: string; challenge: string; expires: number } | undefined;

export function prepareAdminRecovery(email: string, challenge: string) {
  pending = { email, challenge, expires: Date.now() + 600_000 };
}

export function adminRecovery() {
  return pending && pending.expires > Date.now() ? pending : undefined;
}

export function clearAdminRecovery() {
  pending = undefined;
}
