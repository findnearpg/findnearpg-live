import { config } from '../src/config.js';
import { closeDatabase, migrate } from '../src/local-database.js';

export function resetTestDatabase() {
  if (config.appEnv !== 'local' || config.localDatabase !== ':memory:') {
    throw new Error('Tests only support disposable in-memory databases');
  }
  closeDatabase();
  migrate();
}
