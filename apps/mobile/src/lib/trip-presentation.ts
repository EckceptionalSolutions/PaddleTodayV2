import { tripLocalEpoch, type Trip } from '@paddletoday/api-contract';
import { tripLocalToday } from './trip-dashboard';

export function tripPhase(trip: Trip, now: Date) {
  if (trip.status !== 'planned') return trip.status;
  if (!trip.date) return 'undated';
  const today = tripLocalToday(trip, now);
  if (trip.date > today) return 'upcoming';
  if ((trip.expectedDate || trip.date) < today) return 'past';
  return trip.date < today ? 'overnight' : 'today';
}

export type TripPhase = ReturnType<typeof tripPhase>;
export function isActivePlan(phase: TripPhase) {
  return phase !== 'past' && phase !== 'completed' && phase !== 'cancelled';
}

export function tripAction(phase: TripPhase, hasRecap: boolean) {
  if (hasRecap) return 'view';
  if (phase === 'cancelled') return 'repeat';
  if (phase === 'completed' || phase === 'past') return 'log';
  if (phase === 'today' || phase === 'overnight') return 'record';
  return 'edit';
}

export function tripClock(date: string, time: string, zone: string) {
  if (!time) return '';
  const instant = tripLocalEpoch(date, time, zone);
  if (instant === null) return [time, zone].filter(Boolean).join(' ');
  return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(instant);
}

export function tripDay(date: string) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
