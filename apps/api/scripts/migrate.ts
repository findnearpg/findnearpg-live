import { closeDatabase, localDatabase, migrate } from '../src/local-database.js';
import { verifyDatabaseBoundaries } from '../src/db.js';

try {
  if (!process.argv.includes('--verify')) migrate();
  else localDatabase();
  await verifyDatabaseBoundaries();
  console.log('Local FindNearPG schema verified.');
} finally {
  closeDatabase();
}
