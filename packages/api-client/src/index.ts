import { catalogBlockRequest, restoreCatalog } from './catalog-transfer';
import { unpackMobileConditions } from '@paddletoday/api-contract';
import type {
  ApiErrorResponse,
  CreateAppFeedbackRequest,
  CreateAppFeedbackResponse,
  CreateRiverRequestRequest,
  CreateRiverRequestResponse,
  CreateRouteReportRequest,
  CreateRouteReportResponse,
  CreateRiverAlertRequest,
  CreateRiverAlertResponse,
  UnsubscribeRiverAlertResponse,
  CreateRouteContributionRequest,
  CreateRouteContributionResponse,
  AreaNotificationSubscriptionInput,
  AreaNotificationSubscriptionPatch,
  AreaNotificationSubscriptionResponse,
  RiverDetailResponse,
  RiverGroupResponse,
  RiverGeometryResponse,
  RiverHistoryResponse,
  RiverCamerasResponse,
  RiverGaugeContextResponse,
  RouteCommunityResponse,
  RiverSummaryResponse,
  RiverCatalogResponse,
  ExploreCatalogResponse,
  WeekendSummaryResponse,
  AccountSyncRequest,
  AccountSyncSnapshot,
  MobileRouteScope,
  MobileRouteCatalogResponse,
  MobileSearchIndex,
  MobileSummaryResponse,
  MobileExploreResponse,
  MobileWeekendResponse,
} from '@paddletoday/api-contract';

export type DeletionStatus = 'none' | 'requested' | 'processing' | 'retry-needed' | 'complete';
export interface AccountDeletionResponse {
  requestId: string;
  deletionRequested: boolean;
  deletionComplete: boolean;
  deleted: boolean;
  deletionStatus: DeletionStatus;
}

export function accountDeletionMessage(status: DeletionStatus) {
  switch (status) {
    case 'complete': return 'Your account was deleted.';
    case 'retry-needed': return 'Account deletion needs another attempt. PaddleToday will retry automatically. Contact support if the delay continues.';
    case 'requested': return 'Account deletion was requested. PaddleToday will continue even if you close the app.';
    case 'processing': return 'Account deletion is in progress. PaddleToday will continue even if you close the app.';
    default: return 'Account deletion has not been confirmed. Check your account status before trying again.';
  }
}

function deletionResult(payload: Record<string, unknown>, status: number): AccountDeletionResponse {
  const requested = payload.deletionRequested === true;
  const complete = requested && status === 200 && payload.deletionComplete === true && payload.deleted !== false
    && (payload.deletionStatus === undefined || payload.deletionStatus === 'complete');
  return {
    requestId: String(payload.requestId ?? ''), deletionRequested: requested,
    deletionComplete: complete, deleted: complete,
    deletionStatus: !requested ? 'none' : complete ? 'complete'
      : payload.deletionStatus === 'retry-needed' || payload.deletionStatus === 'requested' ? payload.deletionStatus : 'processing',
  };
}

export class PaddleTodayApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly requestId: string | null;

  constructor(args: { message: string; status: number; code?: string | null; requestId?: string | null }) {
    super(args.message);
    this.name = 'PaddleTodayApiError';
    this.status = args.status;
    this.code = args.code ?? null;
    this.requestId = args.requestId ?? null;
  }
}

export interface RequestOptions {
  cache?: RequestCache;
  signal?: AbortSignal;
  headers?: HeadersInit;
}

interface JsonRequestOptions extends RequestOptions {
  body?: unknown;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
}

export interface RiverHistoryRequestOptions extends RequestOptions {
  days?: number;
}

export interface PaddleTodayApiClient {
  getMobileSearchIndex(options?: RequestOptions): Promise<MobileSearchIndex>;
  getMobileCatalog(scope?: MobileRouteScope, options?: RequestOptions & { previous?: MobileRouteCatalogResponse }): Promise<MobileRouteCatalogResponse>;
  getMobileSummary(scope?: MobileRouteScope, options?: RequestOptions & { summaryCatalog?: string }): Promise<MobileSummaryResponse>;
  getMobileExplore(scope?: MobileRouteScope, options?: RequestOptions): Promise<MobileExploreResponse>;
  getMobileWeekend(scope?: MobileRouteScope, options?: RequestOptions & { forecastCatalog?: string }): Promise<MobileWeekendResponse>;
  getExplore(options?: RequestOptions): Promise<ExploreCatalogResponse>;
  getCatalog(options?: RequestOptions): Promise<RiverCatalogResponse>;
  getSummary(options?: RequestOptions & { nearby?: Pick<MobileRouteScope, 'latitude' | 'longitude' | 'radiusMiles'> }): Promise<RiverSummaryResponse>;
  getWeekendSummary(options?: RequestOptions): Promise<WeekendSummaryResponse>;
  getRiverDetail(slug: string, options?: RequestOptions): Promise<RiverDetailResponse>;
  getRiverGroup(riverId: string, options?: RequestOptions): Promise<RiverGroupResponse>;
  getRiverGeometry(slug: string, options?: RequestOptions): Promise<RiverGeometryResponse>;
  getRiverCameras(slug: string, options?: RequestOptions): Promise<RiverCamerasResponse>;
  getRiverGaugeContext(slug: string, options?: RequestOptions): Promise<RiverGaugeContextResponse>;
  getRiverHistory(slug: string, options?: RiverHistoryRequestOptions): Promise<RiverHistoryResponse>;
  getRouteCommunity(slug: string, options?: RequestOptions): Promise<RouteCommunityResponse>;
  unsubscribeRiverAlert(input: { alertId: string; token: string }, options?: RequestOptions): Promise<UnsubscribeRiverAlertResponse>;
  createRiverAlert(input: CreateRiverAlertRequest, options?: RequestOptions): Promise<CreateRiverAlertResponse>;
  createAreaNotificationSubscription(
    input: AreaNotificationSubscriptionInput,
    options?: RequestOptions,
  ): Promise<AreaNotificationSubscriptionResponse>;
  updateAreaNotificationSubscription(
    input: AreaNotificationSubscriptionPatch,
    options?: RequestOptions,
  ): Promise<AreaNotificationSubscriptionResponse>;
  createAppFeedback(input: CreateAppFeedbackRequest, options?: RequestOptions): Promise<CreateAppFeedbackResponse>;
  createRiverRequest(input: CreateRiverRequestRequest, options?: RequestOptions): Promise<CreateRiverRequestResponse>;
  createRouteReport(input: CreateRouteReportRequest, options?: RequestOptions): Promise<CreateRouteReportResponse>;
  createRouteContribution(
    input: CreateRouteContributionRequest,
    options?: RequestOptions
  ): Promise<CreateRouteContributionResponse>;
  getAccountSync(idToken: string, options?: RequestOptions): Promise<{ requestId: string; snapshot: AccountSyncSnapshot }>;
  applyAccountSync(idToken: string, input: AccountSyncRequest, options?: RequestOptions): Promise<{
    requestId: string; snapshot: AccountSyncSnapshot; receipts: import('@paddletoday/api-contract').AccountSyncReceipt[];
  }>;
  deleteAccount(idToken: string, options?: RequestOptions): Promise<AccountDeletionResponse>;
  getAccountDeletion(idToken: string, options?: RequestOptions): Promise<AccountDeletionResponse>;
  registerAccount(idToken: string, options?: RequestOptions): Promise<{
    requestId: string; uid: string; revision: number; epoch: number;
  }>;
}

export function createPaddleTodayApiClient(args: {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  headers?: HeadersInit;
  timeoutMs?: number;
  compactConditions?: boolean;
  incrementalCatalog?: boolean;
}): PaddleTodayApiClient {
  const fetchImpl = args.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('A fetch implementation is required to create the PaddleToday API client.');
  }

  const baseUrl = normalizeBaseUrl(args.baseUrl);

  async function requestJson<T>(path: string, options?: JsonRequestOptions): Promise<T> {
    const hasBody = options?.body !== undefined;
    const timeout = createRequestTimeout(args.timeoutMs, options?.signal);
    try {
      const headers: Record<string, string> = {
        accept: 'application/json',
        ...(hasBody ? { 'content-type': 'application/json' } : {}),
      };
      for (const source of [args.headers, options?.headers]) {
        new Headers(source).forEach((value, name) => { headers[name] = value; });
      }
      const response = await fetchImpl(new URL(path, baseUrl), {
        method: options?.method ?? 'GET',
        headers,
        cache: options?.cache,
        signal: timeout.signal,
        body: hasBody ? JSON.stringify(options.body) : undefined,
      });

      // The deadline and caller cancellation must cover the body download too.
      // Fetch resolves at the headers, which can arrive well before the JSON.
      const payload = await readJsonBody(response);

      if (!response.ok) {
        const errorPayload = isApiErrorResponse(payload) ? payload : null;
        throw new PaddleTodayApiError({
          message:
            errorPayload?.message ??
            buildResponseErrorMessage(response.status),
          status: response.status,
          code: errorPayload?.error ?? null,
          requestId: errorPayload?.requestId ?? null,
        });
      }

      if (!isJsonObject(payload)) {
        throw new PaddleTodayApiError({
          message: buildInvalidSuccessBodyMessage(response.status),
          status: response.status,
        });
      }

      if ((path === '/api/account' && options?.method === 'DELETE') || path === '/api/account/deletion') {
        return deletionResult(payload, response.status) as T;
      }
      return payload as T;
    } catch (error) {
      if (timeout.timedOut()) {
        throw new PaddleTodayApiError({
          message: `PaddleToday API request timed out after ${args.timeoutMs}ms.`,
          status: 0,
          code: 'request_timeout',
        });
      }

      throw error;
    } finally {
      timeout.cleanup();
    }

  }

  async function requestConditions<T>(path: string, options?: RequestOptions) {
    if (args.compactConditions) path += (path.includes('?') ? '&' : '?') + 'conditions=v1';
    const body = await requestJson<Record<string, unknown>>(path, options);
    return unpackMobileConditions(body) as T;
  }

  return {
    getMobileSearchIndex(options) {
      return requestJson<MobileSearchIndex>('/api/mobile/search-index.json', options);
    },
    async getMobileCatalog(scope, { previous, ...options } = {}) {
      const path = mobileDiscoveryPath('catalog', scope);
      if (args.incrementalCatalog && !scope?.slugs) {
        const url = path + (path.includes('?') ? '&' : '?') + 'blocks=' + catalogBlockRequest(previous);
        const body = await requestJson<Parameters<typeof restoreCatalog>[0]>(url, options);
        const catalog = restoreCatalog(body, previous);
        if (catalog) return catalog;
      }
      return requestJson<MobileRouteCatalogResponse>(path, options);
    },
    getMobileSummary(scope, { summaryCatalog, ...options } = {}) {
      const path = mobileDiscoveryPath('summary', scope);
      return requestConditions<MobileSummaryResponse>(summaryCatalog
        ? path + (path.includes('?') ? '&' : '?') + 'summaryCatalog=' + encodeURIComponent(summaryCatalog)
        : path, options);
    },
    getMobileExplore(scope, options) {
      return requestConditions<MobileExploreResponse>(mobileDiscoveryPath('explore', scope), options);
    },
    getMobileWeekend(scope, { forecastCatalog, ...options } = {}) {
      const path = mobileDiscoveryPath('weekend', scope);
      if (forecastCatalog) {
        return requestJson<MobileWeekendResponse>(path + (path.includes('?') ? '&' : '?')
          + 'forecastCatalog=' + encodeURIComponent(forecastCatalog), options);
      }
      return requestJson<MobileWeekendResponse>(scope?.latitude === undefined ? path :
        `${path}&includeAlternativeCatalog=1`, options);
    },
    getCatalog(options) {
      return requestJson<RiverCatalogResponse>('/api/rivers/catalog.json', options);
    },
    getExplore(options) {
      return requestJson<ExploreCatalogResponse>('/api/rivers/explore.json', options);
    },
    getSummary({ nearby, ...options } = {}) {
      return requestJson<RiverSummaryResponse>(discoveryPath('/api/rivers/summary.json', nearby), options);
    },
    getWeekendSummary(options) {
      return requestJson<WeekendSummaryResponse>('/api/weekend/summary.json', options);
    },
    getRiverDetail(slug, options) {
      return requestJson<RiverDetailResponse>(
        `/api/rivers/${encodeURIComponent(slug)}.json`,
        options
      );
    },
    getRiverGroup(riverId, options) {
      return requestJson<RiverGroupResponse>(
        `/api/river-groups/${encodeURIComponent(riverId)}.json`,
        options
      );
    },
    getRiverHistory(slug, options) {
      const days = options?.days ?? 7;
      return requestJson<RiverHistoryResponse>(
        `/api/rivers/${encodeURIComponent(slug)}/history.json?days=${encodeURIComponent(String(days))}`,
        options
      );
    },
    getRouteCommunity(slug, options) {
      return requestJson<RouteCommunityResponse>(
        `/api/rivers/${encodeURIComponent(slug)}/community.json`,
        options
      );
    },
    unsubscribeRiverAlert(input, options) {
      return requestJson<UnsubscribeRiverAlertResponse>('/api/alerts/unsubscribe', {
        ...options, method: 'POST', body: input,
      });
    },
    createRiverAlert(input, options) {
      return requestJson<CreateRiverAlertResponse>('/api/alerts', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
    createAreaNotificationSubscription(input, options) {
      return requestJson<AreaNotificationSubscriptionResponse>('/api/notification-subscriptions', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
    updateAreaNotificationSubscription(input, options) {
      return requestJson<AreaNotificationSubscriptionResponse>(
        `/api/notification-subscriptions/${encodeURIComponent(input.subscriptionId)}`,
        {
          ...options,
          method: 'PATCH',
          body: input,
        },
      );
    },
    getRiverCameras(slug, options) {
      return requestJson<RiverCamerasResponse>(`/api/rivers/${encodeURIComponent(slug)}/cameras.json`, options);
    },
    getRiverGaugeContext(slug, options) {
      return requestJson<RiverGaugeContextResponse>(`/api/rivers/${encodeURIComponent(slug)}/gauge-context.json`, options);
    },
    getRiverGeometry(slug, options) {
      return requestJson<RiverGeometryResponse>(
        `/api/rivers/${encodeURIComponent(slug)}/geometry.json`,
        options
      );
    },
    getAccountSync(idToken, options) {
      return requestJson('/api/account/sync', { ...options, cache: 'no-store', headers: { ...new Headers(options?.headers), authorization: `Bearer ${idToken}` } });
    },
    applyAccountSync(idToken, input, options) {
      return requestJson('/api/account/sync', { ...options, method: 'POST', cache: 'no-store', headers: { ...new Headers(options?.headers), authorization: `Bearer ${idToken}` }, body: input });
    },
    deleteAccount(idToken, options) {
      return requestJson('/api/account', { ...options, method: 'DELETE', cache: 'no-store', headers: { ...new Headers(options?.headers), authorization: `Bearer ${idToken}` } });
    },
    getAccountDeletion(idToken, options) {
      return requestJson('/api/account/deletion', { ...options, cache: 'no-store', headers: { ...new Headers(options?.headers), authorization: `Bearer ${idToken}` } });
    },
    registerAccount(idToken, options) {
      return requestJson('/api/account', { ...options, method: 'POST', cache: 'no-store', headers: { authorization: `Bearer ${idToken}` } });
    },
    createAppFeedback(input, options) {
      return requestJson<CreateAppFeedbackResponse>('/api/feedback', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
    createRiverRequest(input, options) {
      return requestJson<CreateRiverRequestResponse>('/api/route-request', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
    createRouteReport(input, options) {
      return requestJson<CreateRouteReportResponse>('/api/route-contributions', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
    createRouteContribution(input, options) {
      return requestJson<CreateRouteContributionResponse>('/api/route-contributions', {
        ...options,
        method: 'POST',
        body: input,
      });
    },
  };
}

function mobileDiscoveryPath(kind: string, scope: MobileRouteScope = {}) {
  return discoveryPath(`/api/mobile/${kind}.json`, scope);
}

function discoveryPath(path: string, scope: MobileRouteScope = {}) {
  const params = new URLSearchParams();
  if (scope.latitude !== undefined) params.set('latitude', String(scope.latitude));
  if (scope.longitude !== undefined) params.set('longitude', String(scope.longitude));
  if (scope.radiusMiles !== undefined) params.set('radiusMiles', String(scope.radiusMiles));
  if (scope.state) params.set('state', scope.state);
  if (scope.slugs !== undefined) params.set('slugs', [...new Set(scope.slugs)].sort().join(','));
  // React Native's URLSearchParams does not implement the newer size getter.
  // Test the serialized query so native nearby and empty saved scopes survive.
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function createRequestTimeout(timeoutMs: number | undefined, externalSignal: AbortSignal | undefined) {
  if (!timeoutMs || timeoutMs <= 0) {
    return {
      signal: externalSignal,
      timedOut: () => false,
      cleanup: () => undefined,
    };
  }

  const controller = new AbortController();
  let didTimeout = false;

  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  function abortFromExternalSignal() {
    controller.abort();
  }

  if (externalSignal?.aborted) {
    controller.abort();
  } else {
    externalSignal?.addEventListener('abort', abortFromExternalSignal, { once: true });
  }

  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    cleanup: () => {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', abortFromExternalSignal);
    },
  };
}

function normalizeBaseUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('PaddleToday API base URL cannot be empty.');
  }

  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

async function readJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new PaddleTodayApiError({
      message: buildInvalidSuccessBodyMessage(response.status),
      status: response.status,
    });
  }
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!isJsonObject(value)) {
    return false;
  }

  return typeof value.error === 'string' && (value.message === undefined || typeof value.message === 'string');
}

function buildResponseErrorMessage(status: number) {
  if (status >= 500) return 'PaddleToday is temporarily unavailable. Please try again shortly.';
  if (status === 429) return 'PaddleToday is receiving too many requests. Wait a moment and try again.';
  return 'PaddleToday could not complete this request. Please try again.';
}

function buildInvalidSuccessBodyMessage(status: number) {
  if (status >= 400) return buildResponseErrorMessage(status);
  return 'PaddleToday could not read the response. Please try again.';
}
export * from './trips';
export * from './trip-repository';
export * from './trip-dashboard';
