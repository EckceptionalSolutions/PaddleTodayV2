export type OperationsRun = {
  id: string;
  kind?: string;
  type?: string;
  startedAt?: string;
  completedAt?: string;
  status?: string;
  taskId?: string;
  summary?: string;
  [field: string]: unknown;
};

export type RunChunk = {
  sha256: string;
  count: number;
  newest: number | null;
  undated: number;
};

export type RunHistory = {
  version: number;
  updatedAt?: string;
  archive?: {
    chunks: RunChunk[];
    count: number;
    latestByKind: OperationsRun[];
    routeWindow: OperationsRun[];
    indexedAt: number;
  };
  runs: OperationsRun[];
};

export function latestByKind(runs: OperationsRun[]) {
  const latest = new Map<string | undefined, OperationsRun>();
  for (const run of runs) {
    const previous = latest.get(run.kind);
    if (!previous || Date.parse(run.startedAt ?? '') > Date.parse(previous.startedAt ?? '')) {
      latest.set(run.kind, run);
    }
  }
  return latest;
}

function isRouteRun(run: OperationsRun) {
  const kind = run.kind ?? run.type ?? '';
  return kind === 'route_implementation' || kind.includes('route_worker')
    || kind === 'route-planning-review' || kind === 'route_planning_review';
}

export function isNoAdd(run: OperationsRun) {
  return run.status?.includes('blocked') || run.status?.includes('no_add');
}

export function routeRuns(runs: OperationsRun[]) {
  return runs.filter(isRouteRun)
    .sort((a, b) => Date.parse(b.startedAt ?? '') - Date.parse(a.startedAt ?? ''));
}

// Keep the throughput window and enough older rows to reproduce cadence and
// the unbroken no-add streak, even if a later append is backdated.
export function routeWindow(runs: OperationsRun[], now: number): OperationsRun[] {
  const window: OperationsRun[] = [];
  let streakOpen = true;
  for (const run of routeRuns(runs)) {
    if (!streakOpen && Date.parse(run.startedAt ?? '') < now - 86_400_000) break;
    const { id, kind, type, startedAt, completedAt, status } = run;
    window.push({ id, kind, type, startedAt, completedAt, status });
    if (!isNoAdd(run)) streakOpen = false;
  }
  return window;
}
