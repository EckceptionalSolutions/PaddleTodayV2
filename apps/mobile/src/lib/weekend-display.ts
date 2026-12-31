import { normalizeApiText, type RankedWeekendRoute, type RiverOutlook, type WeekendSummaryApiItem } from '@paddletoday/api-contract';

type Forecast = WeekendSummaryApiItem['weekend'];

// The shortlist doesn't carry a range. Only borrow the public detail range
// when it describes the same forecast. Never infer one from the point score.
export function matchingRange(weekend: Forecast, outlook?: RiverOutlook) {
  const dates = (label: string) => label.replace(/[–—]/g, '-').trim();
  if (!outlook || outlook.id !== 'weekend' || outlook.availability !== 'available' ||
      weekend.label === 'Weekend' || !weekend.label || dates(weekend.label) !== dates(outlook.label) ||
      outlook.score !== weekend.score || outlook.rating !== weekend.rating ||
      outlook.confidence !== weekend.confidence) return null;
  const range = outlook.scoreRange;
  return range && range.min >= 0 && range.min < range.max && range.max <= 100 &&
    range.min <= weekend.score && weekend.score <= range.max ? range : null;
}

// Pull the known weather sentence out of the public copy. Unrecognized
// conditions, access notices, winter warnings and qualifications stay visible.
export function weekendBrief(weekend: Forecast) {
  const text = normalizeApiText(weekend.explanation) || normalizeApiText(weekend.summary);
  const weather: string[] = [];
  const caution = text
    .replace(/(?:Weekend(?: \([^)]+\))?): (No thunderstorm signal is showing|Storm signal is present)(?:, (\d+)% rain chance)?(?:, winds up to (\d+) mph)?(?:, gusts to (\d+) mph)?\./i,
      (_, storm: string, rain?: string, wind?: string, gust?: string) => {
        if (/^Storm/i.test(storm)) weather.push('Storm risk');
        if (rain) weather.push('Rain ' + rain + '%');
        if (wind) weather.push('Wind to ' + wind + ' mph');
        if (gust) weather.push('Gusts ' + gust + ' mph');
        return '';
      })
    .replace(/Gauge is steady enough that today's [a-z -]+ call should not shift much on its own\./i, '')
    .replace('Gauge is still rising, which tends to improve low days and worsen high days.', 'Gauge rising.')
    .replace('Gauge is falling, which tends to improve high days and worsen low days.', 'Gauge falling.')
    .replace("Not enough recent gauge history to read the trend. The current level and weather inform this outlook; the river's direction is uncertain.", 'Gauge trend uncertain.')
    .replace('Re-check this before you commit to the drive.', '')
    .replace('A scoring limit shapes this range. Actual conditions remain uncertain.', 'Score limited · Conditions uncertain.')
    .replace(/\s+/g, ' ').trim();
  const recheck = text.includes('Re-check this before you commit to the drive.');
  return { weather: weather.join(' · '), caution, recheck };
}

type Candidate = Pick<RankedWeekendRoute, 'weekend' | 'travelMinutes'>;

// Compare only the first two eligible picks in the active category. A close
// score doesn't imply the same weather, water level or access conditions.
export function weekendPickReason(pick: Candidate, next?: Candidate) {
  const a = pick.weekend;
  if (!next) return null;
  const b = next.weekend;
  if (a.label !== b.label || ![a, b].every(w =>
    (w.rating === 'Strong' || w.rating === 'Good') && Number.isFinite(w.score))) return null;
  const delta = a.score - b.score;
  const time = weekendDriveDifference(pick.travelMinutes, next.travelMinutes);
  if (time && pick.travelMinutes != null && next.travelMinutes != null && pick.travelMinutes < next.travelMinutes) {
    const lead = Math.abs(delta) <= 3 ? 'Similar score' : delta > 0 ? 'Higher score' : 'Lower score';
    return lead + ', ' + time + ' closer than the next pick.';
  }
  if (delta > 0) return 'Scores ' + delta + (delta === 1 ? ' point' : ' points') + ' above the next pick.';
  if (a.confidence && b.confidence && a.confidence !== b.confidence &&
      (a.confidence === 'High' || b.confidence === 'Low')) {
    return 'Higher forecast confidence than the next pick.';
  }
  return null;
}

export function weekendDriveDifference(a: number | null, b: number | null) {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
  const minutes = Math.abs(a - b);
  return [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + 'h' : '', minutes % 60 ? minutes % 60 + 'm' : ''].filter(Boolean).join(' ');
}
