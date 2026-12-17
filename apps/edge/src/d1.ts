import type { Driver, Row } from '../../api/src/db.js';

export function d1Driver(database: D1Database): Driver {
  return async statements => {
    const prepared = statements.map(({ sql, params }) => {
      const query = database.prepare(sql);
      return params.length ? query.bind(...params) : query;
    });
    const results = prepared.length === 1
      ? [await prepared[0]!.all<Row>()]
      : await database.batch<Row>(prepared);
    return results.map(result => {
      if (!result.success) throw new Error('D1 query failed');
      return { rows: result.results, rowCount: result.results.length || result.meta.changes };
    });
  };
}
