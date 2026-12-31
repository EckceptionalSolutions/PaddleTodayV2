import { validTimeZone } from '@paddletoday/api-contract';
import type { PaddleTrackingSession } from './paddle-tracking';

type RecordingClock = Pick<PaddleTrackingSession, 'status' | 'startedAt' | 'endedAt' | 'pausedAt' | 'pausedDurationMs'>;

export function trackingElapsedSeconds(session: RecordingClock, now: number) {
  const end = session.status === 'finished' ? session.endedAt : session.status === 'paused' ? session.pausedAt : now;
  return Math.max(0, Math.round(((end ?? now) - session.startedAt - session.pausedDurationMs) / 1000));
}

// Checkpoints can advance even when the track has no new coordinates.
export function pointAge(timestamp: number | undefined, now: number) {
  if (timestamp === undefined) return 'Waiting for a GPS point';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 5) return 'GPS point just recorded';
  return seconds < 60 ? `Last GPS point ${seconds}s ago` : `Last GPS point ${Math.floor(seconds / 60)} min ago`;
}

export function recordingStart(startedAt: number, zone?: string) {
  const timeZone = zone && validTimeZone(zone) ? zone : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parts = Object.fromEntries(format.formatToParts(startedAt).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, timeZone };
}
