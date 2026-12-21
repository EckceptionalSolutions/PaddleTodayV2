import { type FlowGuard, SNAPSHOT_MAX_AGE_MS, type ExploreCatalogResponse, type RiverDetailResponse, type RiverGroupResponse,
  type RiverSummaryResponse, type WeekendSummaryResponse } from '@paddletoday/api-contract';

export type TimedSnapshot = ExploreCatalogResponse | RiverSummaryResponse | RiverGroupResponse |
  RiverDetailResponse | WeekendSummaryResponse;

// The board's age limit is inclusive. A winter deadline is exclusive.
// Ignore boundaries already reflected in the current presentation.
export function nextSnapshotDeadline(data: TimedSnapshot | undefined, projectedAt: number) {
  if (!data) return Infinity;
  let next = Infinity;
  function consider(time: number) {
    if (time > projectedAt && time < next) next = time;
  }
  if (data.generatedAt) consider(Date.parse(data.generatedAt) + SNAPSHOT_MAX_AGE_MS + 1);
  function visit(item: { generatedAt: string; winterValidUntil?: string; flowGuard?: FlowGuard }) {
    if (item.flowGuard) consider(Date.parse(item.flowGuard.validUntil));
    if (item.winterValidUntil) consider(Date.parse(item.winterValidUntil));
    if (item.generatedAt !== data?.generatedAt) consider(Date.parse(item.generatedAt) + SNAPSHOT_MAX_AGE_MS + 1);
  }
  if ('rivers' in data) data.rivers.forEach(visit);
  else if ('routes' in data.result) data.result.routes.forEach(visit);
  else visit(data.result);
  return next;
}

// Native timers can fire early or resume after a suspension. Always check the
// clock before expiring evidence, and cancel a replaced response's timer.
export function scheduleSnapshotDeadline(deadline: number, refresh: () => void) {
  if (!Number.isFinite(deadline)) return;
  let timer: ReturnType<typeof setTimeout>;
  function check() {
    const remaining = deadline - Date.now();
    if (remaining > 0) timer = setTimeout(check, Math.min(remaining, 2_147_483_647));
    else refresh();
  }
  check();
  return () => clearTimeout(timer);
}
