import { closePool } from '../src/db.js';
import { migrate } from './migrations.js';

try {
  for (const file of await migrate()) console.log(`applied ${file}`);
  console.log('migrations up to date');
} catch (error) {
  console.error('Migration failed:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await closePool();
}
