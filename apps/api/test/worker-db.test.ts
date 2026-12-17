import { expect, it } from 'vitest';
import { query, withRequestDatabase, type Driver } from '../src/db.js';

it('isolates D1 bindings across invocations and fails closed after an exception', async () => {
  const driver = (n: number): Driver => async () => [{ rows: [{ n }], rowCount: 1 }];
  const read = () => query('select 1 as n').then(r => r.rows[0]?.n);
  await expect(Promise.all([1, 2].map(n => withRequestDatabase(driver(n), read)))).resolves.toEqual([1,2]);
  await expect(withRequestDatabase(driver(3), async () => { throw new Error('interrupted'); })).rejects.toThrow('interrupted');
  await expect(read()).rejects.toThrow('requires a request scope');
});
