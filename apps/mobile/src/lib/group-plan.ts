import type { TripDraft } from './trip-draft-storage';
import { localTripTime, parseTripTime } from './trip-time';

export function meetingLine(draft: TripDraft) {
  const place = draft.meeting?.trim();
  if (!place) return '';
  const launch = parseTripTime(draft.launch);
  const minutes = Number(draft.leadMinutes ?? 30);
  if (!launch || ![15, 30, 60].includes(minutes)) return place + ' · Confirm time';
  return place + ' · ' + localTripTime(new Date(launch.getTime() - minutes * 60_000)) + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')';
}

export function groupDetails(draft: TripDraft) {
  const meet = meetingLine(draft);
  return [meet && 'Meet at ' + meet, draft.driver?.trim() && 'Shuttle driver · ' + draft.driver.trim(),
    draft.note.trim()].filter(Boolean).join('\n');
}

export function partyCount(draft: TripDraft) {
  const size = Number(draft.groupSize);
  return Number.isInteger(size) && size > 0 && size <= 100 ? size : 0;
}

export function confirmationCount(draft: TripDraft) {
  const count = Number(draft.confirmed);
  return Number.isInteger(count) && count >= 0 && count <= partyCount(draft) ? count : 0;
}

export function crewProgress(draft: TripDraft) {
  const size = partyCount(draft);
  const driver = draft.driver?.trim();
  const vehicle = draft.vehicle.trim();
  const missing = [!draft.meeting?.trim() && 'meeting place', vehicle && !driver && 'driver',
    driver && !vehicle && 'vehicle', !draft.checkIn.trim() && 'check-in time'].filter(Boolean);
  const count = confirmationCount(draft);
  const left = size - count;
  return [size ? count + ' of ' + size + ' confirmed' + (left ? ' · Awaiting ' + left : '') : 'Add group size to track replies',
    missing.length && 'Still to confirm · ' + missing.join(', ')].filter(Boolean).join('\n');
}
