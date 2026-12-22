import { observeRequest, endpointFamily } from './telemetry';
import { createServer, type IncomingMessage } from 'node:http';
import { relative, resolve, sep } from 'node:path';
import { isAdminRequestAuthorized } from '../lib/route-contributions';
import { sendEmpty, sendJson } from './http';
import { createRequestId, parseRequestUrl, readArgValue, shouldLogRequest } from './server-runtime';
import { loadStaticCompressionManifest, resolvePublicAssetFile, resolveStaticFile, resolveNotFoundPage, sendStatic } from './static-route';
import {
  handleHealth,
  handleReady,
  handleRiverDetail,
  handleRiverGroup,
  handleRiverHistory,
  handleRiverSummary,
  handleRiverCatalog,
  handleExploreCatalog,
  handleWeekendSummary,
} from './routes/public-rivers';
import { handleRiverRequest } from './routes/route-requests';
import { handleAppFeedback } from './routes/feedback';
import {
  handleCommunityPhoto,
  handleRouteCommunity,
  handleRoutePhotoSubmission,
} from './routes/route-contributions';
import {
  handleAdminContributionFile,
  handleAdminContributionDelete,
  handleAdminContributionList,
  handleAdminScoringCalibration,
  handleAdminContributionReview,
  handleAdminLogout,
  handleAdminOperationsSnapshot,
  handleAdminRouteCoverage,
  handleAdminRouteAuditList,
  handleAdminRouteAuditUpdate,
  handleAdminRouteRequestList,
  handleAdminRouteRequestMarkReplied,
  handleAdminRouteRequestReply,
  handleAdminSessionCreate,
  handleAdminSessionStatus,
  handleAdminStats,
} from './routes/admin';
import { handleRiverAlertCreate, handleRiverAlertUnsubscribe } from './routes/alerts';
import { handleAreaNotificationCreate, handleAreaNotificationPatch } from './routes/area-notifications';
import { handleRiverGeometry } from './routes/river-geometry';
import { handleRoutePhotoPreview } from './routes/route-photo-preview';
import { handleRiverTripPack } from './routes/trip-pack';
import { handleHistorySnapshot, handleRiverSnapshotRefresh } from './routes/snapshots';
import { decodeRouteRequestStorageKeyParam } from '../lib/route-request-storage-key';
import { accountMethodOptions, accountSyncMethod, handleAccountRoute } from './routes/accounts';
import { handleTrips, isTripsPath } from './routes/trips';
import { handleDayTripAgent, handlePlannerGuest } from './routes/day-trip-agent';
import { handleMobileDiscovery } from './routes/mobile-discovery';
import { handleRiverCameras } from './routes/river-cameras';
import { handleRiverGaugeContext } from './routes/river-gauge-context';

const host = process.env.CANOE_API_HOST || '0.0.0.0';
const staticDirArg = readArgValue('--static');
const staticDir = staticDirArg ? resolve(process.cwd(), staticDirArg) : null;
const staticCompression = loadStaticCompressionManifest(staticDir);
const publicDir = resolve(process.cwd(), 'public');
const port = Number(
  readArgValue('--port') || process.env.CANOE_API_PORT || process.env.PORT || (staticDir ? 4321 : 4322)
);
const startedAt = Date.now();

const server = createServer(async (request, response) => {
  const includeBody = request.method !== 'HEAD';
  observeRequest(request.url, response);
  const requestStartedAt = Date.now();
  const requestId = createRequestId();
  let requestUrl: URL;

  try {
    requestUrl = parseRequestUrl(request.url, request.headers.host);
  } catch {
    console.warn('Rejected malformed request target.');
    return sendJson(response, 400, { requestId, error: 'invalid_request_target' }, includeBody, 'no-store');
  }

  response.on('finish', () => {
    if (shouldLogRequest(requestUrl.pathname, response.statusCode)) {
      console.log(
        `[${new Date().toISOString()}] ${endpointFamily(requestUrl.pathname)} ${response.statusCode} ${Date.now() - requestStartedAt}ms`
      );
    }
  });

  try {
    if (isTripsPath(requestUrl.pathname)) return await handleTrips(request, response, requestUrl, requestId, includeBody);
    if (request.method === 'OPTIONS') {
      if (accountSyncMethod(requestUrl.pathname, 'OPTIONS')) return accountMethodOptions(response);
      const optionsResponse = handleOptions(requestUrl.pathname, response);
      if (optionsResponse) return optionsResponse;
    }

    if (accountSyncMethod(requestUrl.pathname, request.method ?? 'GET')) {
      return await handleAccountRoute(request, response, requestUrl.pathname, requestId, includeBody);
    }
    if (requestUrl.pathname.startsWith('/api/account/')) {
      return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody, 'no-store');
    }

    const writeResponse = await handleWriteRoutes(request, response, requestUrl, requestId, includeBody);
    if (writeResponse) return writeResponse;

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return sendJson(response, 405, { requestId, error: 'method_not_allowed' }, includeBody);
    }

    if (requestUrl.pathname === '/health' || requestUrl.pathname === '/api/health') {
      return handleHealth(response, requestId, includeBody, { staticDir, startedAt });
    }

    if (requestUrl.pathname === '/health/ready' || requestUrl.pathname === '/api/health/ready') {
      return handleReady(response, requestId, includeBody, staticDir);
    }

    if (requestUrl.pathname === '/api/rivers/catalog.json') {
      return handleRiverCatalog(response, requestId, includeBody);
    }

    if (requestUrl.pathname.startsWith('/api/mobile/')) {
      return await handleMobileDiscovery(response, requestId, includeBody, requestUrl);
    }

    if (requestUrl.pathname === '/api/rivers/explore.json') {
      return await handleExploreCatalog(response, requestId, includeBody);
    }

    if (requestUrl.pathname === '/api/rivers/summary.json') {
      return await handleRiverSummary(response, requestId, includeBody, requestUrl.searchParams);
    }

    if (requestUrl.pathname === '/api/weekend/summary.json') {
      return await handleWeekendSummary(response, requestId, includeBody);
    }

    const gaugeContextMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/gauge-context\.json$/);
    if (gaugeContextMatch) return await handleRiverGaugeContext(response, requestId, includeBody, decodeURIComponent(gaugeContextMatch[1] || ''));

    const cameraMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/cameras\.json$/);
    if (cameraMatch) return await handleRiverCameras(response, requestId, includeBody, decodeURIComponent(cameraMatch[1] || ''));

    const detailMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\.json$/);
    if (detailMatch) {
      return await handleRiverDetail(
        response,
        requestId,
        includeBody,
        decodeURIComponent(detailMatch[1] || ''),
        requestUrl.searchParams.has('snapshot_check'),
      );
    }

    const historyMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/history\.json$/);
    if (historyMatch) {
      return await handleRiverHistory(
        requestUrl,
        request,
        response,
        requestId,
        includeBody,
        decodeURIComponent(historyMatch[1] || '')
      );
    }

    const photoPreviewMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/preview-photo\.json$/);
    if (photoPreviewMatch) {
      return handleRoutePhotoPreview(response, requestId, includeBody, decodeURIComponent(photoPreviewMatch[1] || ''));
    }

    const geometryMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/geometry\.json$/);
    if (geometryMatch) {
      return await handleRiverGeometry(
        response,
        requestId,
        includeBody,
        decodeURIComponent(geometryMatch[1] || ''),
      );
    }

    const tripPackMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/trip\.(gpx|ics)$/);
    if (tripPackMatch) {
      return await handleRiverTripPack(
        requestUrl,
        response,
        requestId,
        includeBody,
        decodeURIComponent(tripPackMatch[1] || ''),
        tripPackMatch[2] as 'gpx' | 'ics',
      );
    }

    const groupMatch = requestUrl.pathname.match(/^\/api\/river-groups\/([^/]+)\.json$/);
    if (groupMatch) {
      return await handleRiverGroup(response, requestId, includeBody, decodeURIComponent(groupMatch[1] || ''));
    }

    const riverCommunityMatch = requestUrl.pathname.match(/^\/api\/rivers\/([^/]+)\/community\.json$/);
    if (riverCommunityMatch) {
      return await handleRouteCommunity(
        request,
        response,
        requestId,
        includeBody,
        decodeURIComponent(riverCommunityMatch[1])
      );
    }

    const communityPhotoMatch = requestUrl.pathname.match(/^\/api\/community-photos\/([^/]+)\/([^/]+)\/([^/]+)$/);
    if (communityPhotoMatch) {
      return await handleCommunityPhoto(
        request,
        response,
        requestId,
        decodeURIComponent(communityPhotoMatch[1]),
        decodeURIComponent(communityPhotoMatch[2]),
        decodeURIComponent(communityPhotoMatch[3])
      );
    }

    const size = requestUrl.searchParams.get('imageSize');
    const variant = staticDir && (size === 'card' || size === 'hero') && requestUrl.pathname.startsWith('/gallery/')
      ? resolvePublicAssetFile('/gallery/variants/' + size + '/' + requestUrl.pathname.slice('/gallery/'.length) + '.webp', staticDir) : null;
    const publicAsset = variant || resolvePublicAssetFile(requestUrl.pathname, publicDir);
    if (publicAsset) {
      return sendStatic(response, publicAsset, includeBody);
    }

    if (staticDir) {
      const staticFile = resolveStaticFile(requestUrl.pathname, staticDir, staticCompression);
      if (staticFile) {
        // Authorize the resolved file, including direct requests for packaged gzip assets.
        const file = relative(staticDir, staticFile).split(sep).join('/').toLowerCase();
        const admin = file.startsWith('admin/');
        if (admin && !/^admin\/login\/index\.html(?:\.gz)?$/.test(file) && !isAdminRequestAuthorized(request.headers.cookie)) {
          return sendEmpty(response, 302, {
            location: file.startsWith('admin/operations/') ? '/admin/login/?page=operations' : '/admin/login/',
            'cache-control': 'private, no-store',
          });
        }
        return sendStatic(response, staticFile, includeBody, 200, staticCompression.get(staticFile), admin);
      }
      const notFoundPage = resolveNotFoundPage(requestUrl.pathname, request.headers.accept, staticDir, staticCompression);
      if (notFoundPage) return sendStatic(response, notFoundPage, includeBody, 404, staticCompression.get(notFoundPage));
    }

    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  } catch {
    console.error('API server request failed.', { family: endpointFamily(requestUrl.pathname) });
    return sendJson(response, 502, { requestId, error: 'live_data_unavailable' }, includeBody);
  }
});

server.listen(port, host, () => {
  if (staticDir) {
    console.log(`canoe-adventures-v2 app+api listening on http://${host}:${port} using ${staticDir}`);
  } else {
    console.log(`canoe-adventures-v2 API listening on http://${host}:${port}`);
  }
});

function handleOptions(pathname: string, response: Parameters<typeof sendEmpty>[0]) {
  if (pathname === '/api/river-request' || pathname === '/api/route-request') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/mobile/day-trip-agent' || pathname === '/api/mobile/planner-guest') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept, cache-control, authorization, x-planner-guest');
  }

  if (pathname === '/api/feedback') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/route-contributions' || pathname === '/api/route-photo-submissions') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/admin/session') {
    return sendCorsOptions(response, 'GET, POST, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/alerts' || pathname === '/api/alerts/unsubscribe') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/notification-subscriptions' || pathname.startsWith('/api/notification-subscriptions/')) {
    return sendCorsOptions(response, 'POST, PATCH, OPTIONS', 'content-type, accept');
  }

  if (pathname === '/api/history/snapshot' || pathname === '/api/snapshots/refresh') {
    return sendCorsOptions(response, 'POST, OPTIONS', 'content-type, accept, authorization, x-history-token');
  }

  if (pathname === '/api/account' || pathname === '/api/account/sync' || pathname === '/api/account/deletion') {
    return accountMethodOptions(response);
  }

  return null;
}

async function handleWriteRoutes(
  request: IncomingMessage,
  response: Parameters<typeof sendEmpty>[0],
  requestUrl: URL,
  requestId: string,
  includeBody: boolean
) {
  const pathname = requestUrl.pathname;

  if ((pathname === '/api/river-request' || pathname === '/api/route-request') && request.method === 'POST') {
    return handleRiverRequest(request, response, requestId, includeBody);
  }

  if (pathname === '/api/mobile/day-trip-agent' && request.method === 'POST') {
    return handleDayTripAgent(request, response, requestId, includeBody);
  }
  if (pathname === '/api/mobile/planner-guest' && request.method === 'POST') {
    return handlePlannerGuest(request, response, requestId, includeBody);
  }

  if (pathname === '/api/feedback' && request.method === 'POST') {
    return handleAppFeedback(request, response, requestId, includeBody);
  }

  if ((pathname === '/api/route-contributions' || pathname === '/api/route-photo-submissions') && request.method === 'POST') {
    return handleRoutePhotoSubmission(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/session' && request.method === 'GET') {
    return handleAdminSessionStatus(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/session' && request.method === 'POST') {
    return handleAdminSessionCreate(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/logout' && request.method === 'POST') {
    return handleAdminLogout(response, requestId, includeBody);
  }

  if (pathname === '/api/admin/route-contributions' && request.method === 'GET') {
    return handleAdminContributionList(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/scoring-calibration' && request.method === 'GET') {
    return handleAdminScoringCalibration(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/route-requests' && request.method === 'GET') {
    return handleAdminRouteRequestList(request, response, requestId, includeBody);
  }

  const adminRouteRequestReplyMatch = pathname.match(/^\/api\/admin\/route-requests\/(.+)\/reply$/);
  if (adminRouteRequestReplyMatch && request.method === 'POST') {
    return handleAdminRouteRequestReply(
      request,
      response,
      requestId,
      includeBody,
      decodeRouteRequestStorageKeyParam(adminRouteRequestReplyMatch[1])
    );
  }

  const adminRouteRequestMarkRepliedMatch = pathname.match(/^\/api\/admin\/route-requests\/(.+)\/mark-replied$/);
  if (adminRouteRequestMarkRepliedMatch && request.method === 'POST') {
    return handleAdminRouteRequestMarkReplied(
      request,
      response,
      requestId,
      includeBody,
      decodeRouteRequestStorageKeyParam(adminRouteRequestMarkRepliedMatch[1])
    );
  }

  if (pathname === '/api/admin/route-audits' && request.method === 'GET') {
    return handleAdminRouteAuditList(request, response, requestId, includeBody);
  }

  const adminRouteAuditMatch = pathname.match(/^\/api\/admin\/route-audits\/([^/]+)$/);
  if (adminRouteAuditMatch && request.method === 'POST') {
    return handleAdminRouteAuditUpdate(
      request,
      response,
      requestId,
      includeBody,
      decodeURIComponent(adminRouteAuditMatch[1])
    );
  }

  if (pathname === '/api/admin/stats' && request.method === 'GET') {
    return handleAdminStats(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/operations' && request.method === 'GET') {
    return handleAdminOperationsSnapshot(request, response, requestId, includeBody);
  }

  if (pathname === '/api/admin/route-coverage' && (request.method === 'GET' || request.method === 'HEAD')) {
    return handleAdminRouteCoverage(request, response, requestId, includeBody);
  }

  const adminContributionReviewMatch = pathname.match(/^\/api\/admin\/route-contributions\/([^/]+)\/review$/);
  if (adminContributionReviewMatch && request.method === 'POST') {
    return handleAdminContributionReview(
      request,
      response,
      requestId,
      includeBody,
      decodeURIComponent(adminContributionReviewMatch[1])
    );
  }

  const adminContributionDeleteMatch = pathname.match(/^\/api\/admin\/route-contributions\/([^/]+)$/);
  if (adminContributionDeleteMatch && request.method === 'DELETE') {
    return handleAdminContributionDelete(
      request,
      response,
      requestId,
      includeBody,
      decodeURIComponent(adminContributionDeleteMatch[1]),
    );
  }

  const adminContributionFileMatch = pathname.match(/^\/api\/admin\/route-contributions\/files\/([^/]+)\/([^/]+)$/);
  if (adminContributionFileMatch && request.method === 'GET') {
    return handleAdminContributionFile(
      request,
      response,
      requestId,
      decodeURIComponent(adminContributionFileMatch[1]),
      decodeURIComponent(adminContributionFileMatch[2])
    );
  }

  if (pathname === '/api/alerts' && request.method === 'POST') {
    return handleRiverAlertCreate(request, response, requestId, includeBody);
  }

  if (pathname === '/api/alerts/unsubscribe' && request.method === 'POST') {
    return handleRiverAlertUnsubscribe(request, response, requestId, includeBody);
  }

  if (pathname === '/api/notification-subscriptions' && request.method === 'POST') {
    return handleAreaNotificationCreate(request, response, requestId, includeBody);
  }

  const areaNotificationMatch = pathname.match(/^\/api\/notification-subscriptions\/([^/]+)$/);
  if (areaNotificationMatch && request.method === 'PATCH') {
    return handleAreaNotificationPatch(
      request,
      response,
      requestId,
      includeBody,
      decodeURIComponent(areaNotificationMatch[1]),
    );
  }

  if (pathname === '/api/history/snapshot' && request.method === 'POST') {
    return handleHistorySnapshot(request, response, requestId, includeBody);
  }

  if (pathname === '/api/snapshots/refresh' && request.method === 'POST') {
    return handleRiverSnapshotRefresh(request, response, requestId, includeBody);
  }

  return null;
}

function sendCorsOptions(response: Parameters<typeof sendEmpty>[0], methods: string, headers: string) {
  return sendEmpty(response, 204, {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': methods,
    'access-control-allow-headers': headers,
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
  });
}
