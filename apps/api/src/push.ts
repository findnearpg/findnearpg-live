import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { bearerToken, hashSecret, requireUser } from './auth.js';
import { adminQuery } from './db.js';
import { ApiError, forbidden } from './errors.js';
import { parse } from './http.js';

// Opt-in, single API process. Keep the registry outside the photo tree and web root.
// Store the same digest that identifies a session in D1, never its bearer.
const directory = process.env.PUSH_DEVICE_DIR;
const registration = z.object({
  address: z.string().max(256).regex(/^(Expo|Exponent)PushToken\[[\w-]+\]$/),
});
type Device = { address: string; digest: string; since: string };
type Update = { latest: string | null; now: string };
const update = async (digest: string) => {
  const [state] = await adminQuery<Update>(
    `select strftime('%Y-%m-%dT%H:%M:%fZ','now') as now,
            (select max(created_at) from notifications where user_id = s.user_id and read_at is null) as latest
     from auth_sessions s where s.token_hash = ?1 and s.revoked_at is null and s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`, [digest]);
  return state;
};

async function store(file: string, device: Device) {
  await writeFile(file + '.tmp', JSON.stringify(device), { mode: 0o600 });
  await rename(file + '.tmp', file);
}

// Serialize registration changes with dispatch, including reassignment after sign-out.
let queue = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.then(() => undefined, () => undefined);
  return result;
}

async function send(address: string) {
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: 'Bearer ' + process.env.EXPO_ACCESS_TOKEN }),
    },
    body: JSON.stringify({
      to: address, channelId: 'updates', title: 'FindNearPG',
      body: 'You have a new update. Open your inbox to see it.', data: { screen: 'notifications' },
    }),
  });
  if (!response.ok) throw new Error('Push service unavailable');
  const { data } = await response.json() as { data?: { status: string; details?: { error?: string } } };
  if (data?.details?.error === 'DeviceNotRegistered') return false;
  if (data?.status !== 'ok') throw new Error('Push request rejected');
  return true;
}

export async function notifyDevice(file: string, deliver = send) {
  const device = JSON.parse(await readFile(file, 'utf8')) as Device;
  const state = await update(device.digest);
  if (!state) return unlink(file);
  if (!state.latest || Date.parse(state.latest) <= Date.parse(device.since)) return;
  if (!await deliver(device.address)) return unlink(file);
  await store(file, { ...device, since: state.latest });
}

export async function pushRoutes(app: FastifyInstance) {
  if (directory) {
    if (!path.isAbsolute(directory)) throw new Error('Use an absolute private PUSH_DEVICE_DIR');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        for (const name of await readdir(directory)) {
          if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
          await enqueue(() => notifyDevice(path.join(directory, name)))
            .catch(() => app.log.warn('Could not dispatch a device notification'));
        }
      } catch { app.log.warn('Device registry unavailable'); }
      finally { busy = false; }
    }, 30000).unref();
    app.addHook('onClose', async () => { clearInterval(timer); await queue; });
  }
  app.route({
    url: '/me/device', method: ['POST', 'DELETE'],
    handler: async request => {
      if (!request.nativeApp) throw forbidden('Device notifications are for the installed apps.');
      await requireUser(request);
      if (!directory) throw new ApiError(503, 'Device notifications are not enabled here.');
      const { address } = parse(registration, request.body);
      const digest = hashSecret(bearerToken(request)!);
      const file = path.join(directory, hashSecret(address) + '.json');
      await enqueue(async () => {
        if (request.method === 'DELETE') {
          const saved = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
          });
          if (saved && JSON.parse(saved).digest === digest) await unlink(file);
        } else {
          const state = await update(digest);
          if (!state) throw forbidden();
          await store(file, { address, digest, since: state.now });
        }
      });
      return { ok: true };
    },
  });
}
