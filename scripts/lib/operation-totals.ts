// A missing aggregate is not evidence of zero traffic or zero spend.
function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function trafficTotals(groups: unknown) {
  const row = Array.isArray(groups) && groups.length === 1 ? groups[0] : null;
  const requests: unknown = row?.count;
  const visits: unknown = row?.sum?.visits;
  const bytes: unknown = row?.sum?.edgeResponseBytes;
  if (!count(requests) || !count(visits) || !count(bytes)) throw new Error('Traffic totals unavailable.');
  return { requests, visits, bytes };
}

export function validCost(cost: unknown, currency: unknown) {
  return typeof cost === 'number' && Number.isFinite(cost) &&
    typeof currency === 'string' && /^[A-Z]{3}$/.test(currency);
}

export function costTotals(rows: unknown): { cost: number; currency: string } {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (!Array.isArray(row) || !validCost(row[0], row[1])) throw new Error('Monthly cost unavailable.');
  return { cost: row[0], currency: row[1] };
}
