// No import of config.ts: this job must never load app environments or either app pool.
import { Client } from 'pg';
import { databaseConfig } from '../src/database-config.js';
import { inspectSecurity, inventory, violation, type Finding } from '../src/database-security.js';

function required(key: string): string {
  const value = process.env[key];
  if (!value || !value.trim()) throw new Error('Missing verification setting');
  return value;
}

async function run() {
  const raw = required('SECURITY_DATABASE_URL');
  const url = new URL(raw);
  const schema = required('DATABASE_SCHEMA');
  const database = required('SECURITY_EXPECTED_DATABASE');
  const host = required('SECURITY_EXPECTED_HOST');
  if ((schema !== 'findnearpg' && schema !== 'public') ||
      url.hostname !== host || !url.username || !url.password || url.search || url.hash ||
      decodeURIComponent(url.pathname.slice(1)) !== database) throw new Error('Invalid target');
  const { connection } = databaseConfig(raw, undefined, schema);
  // Outside loopback, only the certificate-validating direct/session configuration is supported.
  if (!['127.0.0.1', '[::1]'].includes(host) &&
      (!connection.ssl || typeof connection.ssl !== 'object' || !connection.ssl.rejectUnauthorized)) {
    throw new Error('No verified TLS configuration');
  }
  const target = {
    runtime: required('SECURITY_RUNTIME_ROLE'), owner: required('SECURITY_OWNER_ROLE'),
    reader: required('SECURITY_READER_ROLE'), database,
  };
  const client = new Client({ ...connection, connectionTimeoutMillis: 8000,
    application_name: 'findnearpg_security', options: '-c default_transaction_read_only=on' });
  // An idle transport error must not print driver details.
  let disconnected = false;
  client.on('error', () => { disconnected = true; });
  try {
    await client.connect();
    const findings = await inspectSecurity(client, { ...target, schema });
    if (disconnected) throw new Error('Verification interrupted');
    return { findings, matched: findings.length ? undefined : inventory(schema) };
  } finally {
    await client.end();
  }
}

const [mode, ...args] = process.argv.slice(2);
const json = args.includes('--json');
let findings: Finding[];
let matched: ReturnType<typeof inventory> | undefined;
let status: 'pass' | 'blocked' | 'unavailable';
try {
  if ((mode !== 'monitor' && mode !== 'verify') || args.some(a => a !== '--json')) {
    throw new Error('Unknown invocation');
  }
  ({ findings, matched } = await run());
  status = findings.length ? 'blocked' : 'pass';
} catch {
  // Even URL parsing and database errors can contain credentials or SQL text.
  status = 'unavailable';
  findings = [violation('unavailable', 'verification', 'complete read-only snapshot',
    'configuration, connection or query failure')];
}
const detectedAt = new Date().toISOString();
const operation = mode === 'monitor' ? 'monitor' : 'verify';
if (json) {
  console.log(JSON.stringify({ version: 1, operation, detectedAt, status, matched, findings }));
} else {
  console.log(`Database security ${operation} — ${status} — ${detectedAt}`);
  if (matched) {
    console.log(`${matched.schema} · ${matched.tables} tables · ${matched.policies} policies · ` +
      `${matched.routines} routines · ${matched.definers} definers · ${matched.triggers} triggers · ${matched.profile}`);
  }
  for (const f of findings) {
    console.log(`[${f.severity}] ${f.category} · ${f.object} · expected ${f.expected} · observed ${f.observed}. ${f.remediation}`);
  }
}
process.exitCode = status === 'pass' ? 0 : status === 'blocked' ? 1 : 2;
