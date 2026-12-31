import { tripLocalEpoch, type PaddleLog, type Trip, type TripCommand } from '@paddletoday/api-contract';
import { tripLocalToday } from './trip-dashboard';

export type TripLibraryRow =
  | { kind: 'heading'; title: string; toggleCount?: number }
  | { kind: 'upcoming' | 'past'; trip: Trip }
  | { kind: 'log'; log: PaddleLog };

/** Keep custom plan titles intact. Catalog labels use a middle dot before the reach. */
export function tripRowTitle({ title, route }: Pick<Trip, 'title' | 'route'>) {
  if (title !== route.name) return { title, subtitle: route.name };
  const split = title.indexOf(' · ');
  return split > 0 ? { title: title.slice(0, split), subtitle: title.slice(split + 3) } : { title, subtitle: '' };
}

const updateLabels: Partial<Record<TripCommand['type'], string>> = {
  create: 'New plan', plan: 'Plan edited', status: 'Status changed', rsvp: 'RSVP changed',
  name: 'Name changed', vehicle: 'Shuttle updated', 'remove-vehicle': 'Vehicle removed',
  seat: 'Seat changed', 'remove-member': 'Crew changed', transfer: 'Owner changed',
  link: 'New link', revoke: 'Link revoked', join: 'Paddler joined',
};

export function tripUpdateLabel(trip: Trip, viewed = 0) {
  if (viewed >= trip.revision) return undefined;
  const latest = trip.activity.at(-1);
  if (latest?.revision !== trip.revision) return 'New update';
  return updateLabels[latest.action as TripCommand['type']] ?? 'New update';
}

export function nextPaddleSchedule(trip: Trip, now: Date) {
  // Compare local calendar dates, including 23- and 25-hour days.
  const days = (Date.parse(trip.date) - Date.parse(tripLocalToday(trip, now))) / 86400000;
  const countdown = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  const date = new Date(trip.date).toLocaleDateString('en-US', {
    timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric',
    year: days >= 365 ? 'numeric' : undefined,
  });
  if (!trip.launch) return { countdown, when: date + ' · Launch time undecided' };
  const instant = tripLocalEpoch(trip.date, trip.launch, trip.timeZone);
  if (instant === null) return { countdown, when: date + ' · Check launch time' };
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: trip.timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(instant);
  return { countdown, when: date + ' at ' + time };
}

/** Past trips here are the unmatched ones, after removing plans with a recap. */
export function journalTotals(logs: PaddleLog[], unmatched: Trip[], uid: string) {
  const completed = unmatched.filter(trip => trip.status === 'completed' &&
    trip.members.some(member => member.uid === uid && member.rsvp === 'going'));
  let meters = 0, seconds = 0, tracked = 0;
  for (const log of logs) {
    if (!log.track) continue;
    tracked++;
    meters += log.track.distanceMeters;
    seconds += log.track.elapsedSeconds;
  }
  return { paddles: logs.length + completed.length, meters, seconds, tracked };
}

export function upcomingTripRows(trips: Trip[], featuredId: string | undefined, now: Date, expandEarlier = false): TripLibraryRow[] {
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
  earlier.reverse();
  for (const [title, group] of [['Scheduled plans', scheduled], ['Choose a date later', undated], ['Earlier plans', earlier]] as const) {
    if (!group.length) continue;
    const toggleCount = group === earlier && earlier.length > 3 ? earlier.length : undefined;
    rows.push({ kind: 'heading', title, toggleCount });
    if (toggleCount && !expandEarlier) continue;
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
