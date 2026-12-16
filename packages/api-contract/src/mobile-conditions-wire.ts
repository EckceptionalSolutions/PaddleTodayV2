import type { MobileRouteCondition } from './mobile-discovery';

// Only the negotiated wire format uses indexes. Route caches and callers always
// receive ordinary conditions, including all flags and original observation times.
const fields = ['liveData', 'winter', 'summary', 'readiness', 'sources', 'confidence', 'scoreBreakdown'] as const;
type Row = Record<string, unknown>;

export function packMobileConditions(rows: MobileRouteCondition[]) {
  if (rows.length < 25) return { rivers: rows };
  const tables: Record<string, unknown[]> = {};
  const rivers: Row[] = rows.map(row => ({ ...row }));
  for (const field of fields) {
    const values: unknown[] = [];
    const indices = new Map<string, number>();
    for (const row of rivers) {
      const value = row[field];
      if (value == null) continue;
      const key = JSON.stringify(value);
      let index = indices.get(key);
      if (index === undefined) {
        index = values.length;
        values.push(value);
        indices.set(key, index);
      }
      row[field] = index;
    }
    tables[field] = values;
  }
  return { rivers, conditionTablesV1: tables };
}

// Decode a fresh JSON body in place before it enters the query cache.
export function unpackMobileConditions(body: Row) {
  const { conditionTablesV1: tables } = body;
  if (tables === undefined) return body;
  if (!tables || typeof tables !== 'object' || !Array.isArray(body.rivers)) throw Error('Invalid mobile condition tables');
  const rows: Row[] = body.rivers;
  for (const field of fields) {
    const values: unknown = (tables as Row)[field];
    if (!Array.isArray(values)) throw Error('Missing mobile condition table');
    for (let i = 0; i < rows.length; i++) {
      const row: Row = rows[i];
      const index: unknown = row[field];
      if (index == null) continue;
      if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= values.length || !values[index] || typeof values[index] !== 'object') {
        throw Error('Invalid mobile condition reference');
      }
      row[field] = values[index];
    }
  }
  delete body.conditionTablesV1;
  return body;
}
