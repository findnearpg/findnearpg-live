import { mkdir } from 'node:fs/promises';
import { buildApp } from './app.js';
import { config } from './config.js';
import { closePool } from './db.js';

const app = buildApp();

await mkdir(config.uploadDir, { recursive: true });

try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`FindNearPG API listening on :${config.port} (${config.appEnv})`);
} catch (error) {
  console.error('Failed to start API', error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await closePool();
    process.exit(0);
  });
}
