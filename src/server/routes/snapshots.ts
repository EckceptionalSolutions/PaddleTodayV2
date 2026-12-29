import type { ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import type { ApiRequest } from '../http';
import { clean, sendJson } from '../http';
import { captureHistorySnapshotForResults } from '../../lib/history';
import { captureRiverSnapshots, scoreRoutesForSnapshot } from '../../lib/river-snapshots';
import { manualPublicationJournal, type PublicationJournal } from '../../lib/snapshot-publication';
import { UsgsQuotaDeferred } from '../../lib/usgs-quota';
import { getAllRiverScores } from '../../lib/rivers';

type RiverSnapshotCapture = Awaited<ReturnType<typeof captureRiverSnapshots>>;

let activeRiverSnapshotRefresh: {
  startedAt: string;
  promise: Promise<RiverSnapshotCapture>;
} | null = null;

export async function handleHistorySnapshot(
  request: ApiRequest,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean
) {
  if (!requestHasRefreshToken(request, process.env.HISTORY_SNAPSHOT_TOKEN)) {
    return sendJson(
      response,
      401,
      {
        requestId,
        error: 'unauthorized',
        message: 'Missing or invalid history snapshot token.',
      },
      includeBody,
      'no-store'
    );
  }

  let results;
  try {
    results = await getAllRiverScores({ failOnGaugeDeferral: true });
  } catch (error) {
    if (error instanceof UsgsQuotaDeferred) return sendJson(response, 503, { requestId, status: 'deferred', message: error.message }, includeBody, 'no-store');
    throw error;
  }
  const captured = await captureHistorySnapshotForResults({ results });

  return sendJson(
    response,
    200,
    {
      requestId,
      ok: true,
      captured,
    },
    includeBody,
    'no-store'
  );
}

export async function handleRiverSnapshotRefresh(
  request: ApiRequest,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean
) {
  const configuredToken = clean(process.env.SNAPSHOT_REFRESH_TOKEN || process.env.HISTORY_SNAPSHOT_TOKEN, 240);
  if (!requestHasRefreshToken(request, configuredToken)) {
    return sendJson(
      response,
      401,
      {
        requestId,
        error: 'unauthorized',
        message: 'Missing or invalid snapshot refresh token.',
      },
      includeBody,
      'no-store'
    );
  }

  const isAsync = new URL(request.url || '/', 'http://localhost').searchParams.get('async') === '1';
  const existing = activeRiverSnapshotRefresh;
  let current = existing;
  if (!current) {
    const started = Date.now();
    let publication: PublicationJournal | undefined;
    try {
      publication = manualPublicationJournal(started, process.env);
    } catch {
      return sendJson(response, 503, { requestId, error: 'snapshot_configuration',
        message: 'Snapshot refresh is unavailable.' }, includeBody, 'no-store');
    }

    const state = {
      startedAt: new Date(started).toISOString(),
      promise: captureProductionRiverSnapshots(publication),
    };
    current = state;
    activeRiverSnapshotRefresh = state;
    // Both request modes share one active writer in this process. Register
    // cleanup even if the initiating client disconnects before completion.
    void state.promise.then(
      captured => {
        if (activeRiverSnapshotRefresh === state) activeRiverSnapshotRefresh = null;
        if (isAsync) console.log(`[snapshots] async refresh completed at ${captured.generatedAt} using ${captured.storage} storage`);
      },
      () => {
        if (activeRiverSnapshotRefresh === state) activeRiverSnapshotRefresh = null;
        console.error('[snapshots] manual refresh failed. Reconcile storage before retrying.', state.startedAt);
      },
    );
  }

  if (isAsync) {
    return sendJson(response, 202, {
      requestId, ok: true, status: existing ? 'running' : 'started', startedAt: current.startedAt,
    }, includeBody, 'no-store');
  }

  let captured: RiverSnapshotCapture;
  try {
    captured = await current.promise;
  } catch (error) {
    if (error instanceof UsgsQuotaDeferred) return sendJson(response, 503, { requestId, status: 'deferred', message: error.message }, includeBody, 'no-store');
    return sendJson(response, 500, { requestId, error: 'snapshot_failed',
      message: 'Refresh failed. Check the publication before retrying.' }, includeBody, 'no-store');
  }

  return sendJson(
    response,
    200,
    {
      requestId,
      ok: true,
      captured,
    },
    includeBody,
    'no-store'
  );
}

async function captureProductionRiverSnapshots(publication?: PublicationJournal): Promise<RiverSnapshotCapture> {
  const results = await scoreRoutesForSnapshot(12);
  const captured = await captureRiverSnapshots({ results, generatedAt: results[0].generatedAt, publication });

  if (captured.storage !== 'blob') {
    throw new Error('Production snapshot refresh requires Blob Storage configuration.');
  }

  return captured;
}

export function requestHasRefreshToken(
  request: ApiRequest,
  configuredToken: string | undefined,
  production = process.env.NODE_ENV === 'production'
) {
  const providedToken =
    clean(request.headers['x-history-token'], 240) ||
    clean(request.headers.authorization?.replace(/^Bearer\s+/i, ''), 240);

  if (!configuredToken) {
    return !production;
  }

  return secureTokenEquals(providedToken, configuredToken);
}

function secureTokenEquals(provided: string, expected: string) {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}
