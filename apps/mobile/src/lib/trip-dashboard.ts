import type { PaddleLog } from '@paddletoday/api-contract';

export { nextDatedTrip, paddleLogSchedule, tripCoordinationSummary, tripLocalToday } from '@paddletoday/api-client';

const { compare: compareDates } = new Intl.Collator();

export function indexPaddleLogs(logs: Record<string, PaddleLog> | undefined) {
  const paddleLogs = Object.values(logs ?? {});
  const latestByTrip = new Map<string, PaddleLog>();
  for (const log of paddleLogs) {
    if (!log.sourceTripId) continue;
    const previous = latestByTrip.get(log.sourceTripId);
    if (!previous || compareDates(log.updatedAt, previous.updatedAt) > 0) latestByTrip.set(log.sourceTripId, log);
  }
  paddleLogs.sort((a, b) => compareDates(b.date, a.date));
  return { paddleLogs, latestByTrip };
}
