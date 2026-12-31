import type { PaddleLog, Trip } from '@paddletoday/api-contract';
import { tripLocalToday } from './trip-dashboard';

export type TripLibraryRow =
  | { kind: 'heading'; title: string }
  | { kind: 'upcoming' | 'past'; trip: Trip }
  | { kind: 'log'; log: PaddleLog };

/** Keep custom plan titles intact. Catalog labels use a middle dot before the reach. */
export function tripRowTitle({ title, route }: Pick<Trip, 'title' | 'route'>) {
  if (title !== route.name) return { title, subtitle: route.name };
  const split = title.indexOf(' · ');
  return split > 0 ? { title: title.slice(0, split), subtitle: title.slice(split + 3) } : { title, subtitle: '' };
}

export function upcomingTripRows(trips: Trip[], featuredId: string | undefined, now: Date): TripLibraryRow[] {
  const scheduled: Trip[] = [], undated: Trip[] = [], earlier: Trip[] = [];
  const dates = new Map<string, string>();
  for (const trip of trips) {
    if (trip.id === featuredId) continue;
    if (!trip.date) { undated.push(trip); continue; }
    let today = dates.get(trip.timeZone);
    if (today === undefined) { today = tripLocalToday(trip, now); dates.set(trip.timeZone, today); }
    (trip.date >= today ? scheduled : earlier).push(trip);
  }
  const rows: TripLibraryRow[] = [];
  for (const [title, group] of [['Scheduled plans', scheduled], ['Choose a date later', undated], ['Earlier plans', earlier]] as const) {
    if (!group.length) continue;
    rows.push({ kind: 'heading', title });
    for (const trip of group) rows.push({ kind: 'upcoming', trip });
  }
  return rows;
}

export function historyRows(logs: PaddleLog[], trips: Trip[]): TripLibraryRow[] {
  return [...logs.map(log => ({ kind: 'log' as const, log })), ...trips.map(trip => ({ kind: 'past' as const, trip }))];
}

export function tripLibraryKey(row: TripLibraryRow) {
  if (row.kind === 'heading') return 'heading:' + row.title;
  return row.kind + ':' + (row.kind === 'log' ? row.log.id : row.trip.id);
}
