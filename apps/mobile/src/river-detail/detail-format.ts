import type { routeSelectionFacts } from '@paddletoday/api-contract';
import { compactPaddleTime } from '../lib/route-facts';
import { ratingColors } from '../components/rating-pill';
import { type AppColors } from '../theme/tokens';

export function selectionLabels({ distanceMiles, minutes, timeLabel }: ReturnType<typeof routeSelectionFacts>) {
  return {
    distanceLabel: distanceMiles ? `${distanceMiles.toFixed(1).replace(/\.0$/, '')} mi` : 'Unknown',
    // Without a bounded segment estimate, timeLabel may describe the full route.
    paddleTime: minutes && timeLabel ? timeLabel : 'Time unknown',
  };
}

export function selectedSegmentLine(facts: ReturnType<typeof routeSelectionFacts>) {
  return 'Selected segment · ' + segmentMetrics(facts);
}

export function segmentMetrics(facts: ReturnType<typeof routeSelectionFacts>) {
  const { distanceLabel, paddleTime } = selectionLabels(facts);
  return `${facts.distanceMiles ? distanceLabel : 'Distance unknown'} · ${compactPaddleTime(paddleTime)}`;
}

export function ratingBackground(rating: string, colors: AppColors) {
  return { backgroundColor: ratingColors(rating, colors).backgroundColor };
}

export function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

export function ageLabel(value: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return 'Recent';
  }

  const diffHours = Math.max(0, Math.round((Date.now() - timestamp) / (1000 * 60 * 60)));
  if (diffHours < 24) {
    return `${diffHours || 1}h ago`;
  }

  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d ago`;
  }

  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths}mo ago`;
}
