import { buildRiverReadinessViewModel, type RiverAccessPoint, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import { mapUrlForAccessPoint } from '../lib/maps';
import { trackAppEvent } from '../lib/observability';
import { routeDifficulty, routeHeroLine } from './detail-header';
import { type useDetailAccess } from './use-detail-access';

export function useRouteSharing(
  slug: string,
  detail: RiverDetailApiResult | null,
  access: ReturnType<typeof useDetailAccess>,
  isStaleSnapshot: boolean,
) {
  const { needsReview, selectedPutInId, selectedTakeOutId, selectedPutIn, selectedTakeOut } = access;
  const isPlanningRoute = detail?.river.scoreEligibility === 'planning';
  const [shareStatus, setShareStatus] = useState('');
  const [sharePending, setSharePending] = useState(false);
  const [shareCopy, setShareCopy] = useState('');
  const shareRequest = useRef<object | null>(null);
  useEffect(() => {
    shareRequest.current = null;
    setSharePending(false);
    setShareStatus('');
    setShareCopy('');
    return () => { shareRequest.current = null; };
  }, [slug, selectedPutInId, selectedTakeOutId]);

  async function shareRouteCall() {
    if (!detail || needsReview || shareRequest.current) {
      return;
    }

    const message = buildRouteShareMessage(detail, selectedPutIn, selectedTakeOut, isStaleSnapshot, access.segmentLine);
    const request = {};
    shareRequest.current = request;
    setSharePending(true);
    setShareCopy('');
    setShareStatus(isPlanningRoute ? 'Opening share sheet with planning details and access links.' : 'Opening share sheet with the route call and access links.');
    trackAppEvent('route_share_started', {
      slug: detail.river.slug,
      rating: detail.rating,
      score: detail.score,
      put_in_id: selectedPutIn?.id,
      take_out_id: selectedTakeOut?.id,
    });
    try {
      const result = await Share.share({
        title: `${detail.river.name} - ${detail.river.reach}`,
        message,
      });
      if (shareRequest.current !== request) return;
      setShareStatus(result?.action === Share.dismissedAction ? 'Sharing cancelled.' : 'Route summary ready to share.');
    } catch (error) {
      if (shareRequest.current !== request) return;
      if (error instanceof Error && error.name === 'AbortError') {
        setShareStatus('Sharing cancelled.');
      } else {
        setShareStatus('Sharing is unavailable. You can copy the route summary below.');
        setShareCopy(message);
      }
    } finally {
      if (shareRequest.current === request) {
        shareRequest.current = null;
        setSharePending(false);
      }
    }
  }

  return { sharePending, shareRouteCall, shareStatus, shareCopy };
}

function buildRouteShareMessage(
  detail: RiverDetailApiResult,
  putIn: RiverAccessPoint | undefined,
  takeOut: RiverAccessPoint | undefined,
  isStale: boolean,
  segmentLine: string | null,
) {
  const putInUrl = mapUrlForAccessPoint(putIn);
  const takeOutUrl = mapUrlForAccessPoint(takeOut);
  const routeUrl = new URL(`https://paddletoday.com/rivers/${detail.river.slug}/`);
  if (putIn?.id && takeOut?.id) {
    routeUrl.searchParams.set('putin', putIn.id);
    routeUrl.searchParams.set('takeout', takeOut.id);
  }
  const appUrl = new URL(routeUrl);
  appUrl.searchParams.set('openApp', '1');
  const readiness = buildRiverReadinessViewModel(detail);
  const hasCurrentScore = !isStale && readiness.verdict !== 'withheld';
  const isPlanning = detail.river.scoreEligibility === 'planning';
  const lines = [
    `PaddleToday - ${detail.river.name}`,
    segmentLine,
    segmentLine ? `Full route · ${detail.river.reach} · ${routeDifficulty(detail)}` : detail.river.reach,
    isPlanning ? 'Planning route - no same-day score' : `${hasCurrentScore ? `Score ${detail.score}` : 'Current score unavailable'} · ${readiness.verdictLabel}`,
    segmentLine ? null : routeHeroLine(detail),
    `Open in app: ${appUrl}`,
    `Web link: ${routeUrl.toString()}`,
    putInUrl ? `Put-in: ${putIn?.name ?? 'Open map'} ${putInUrl}` : null,
    takeOutUrl ? `Take-out: ${takeOut?.name ?? 'Open map'} ${takeOutUrl}` : null,
    'Check gauges, weather, access, and group fit before launching.',
  ];

  return lines.filter(Boolean).join('\n');
}
