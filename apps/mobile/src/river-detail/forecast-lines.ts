import { normalizeApiText, type RiverOutlook } from '@paddletoday/api-contract';

// A forecast date belongs to the river's calendar, regardless of the phone's time zone.
export function forecastDates(text: string) {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, value => {
    const date = new Date(value + 'T12:00:00Z');
    if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(value)) return value;
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  });
}

export function forecastCopy(text: string) {
  return forecastDates(text).replaceAll('No winter cap indicated.', 'Winter conditions don’t limit the rating.');
}

// The API can withhold a single weekend score when its daily winter assessments
// differ. Do not infer a cause from the absence of a score or from the season.
export function weekendRatingReason(outlook: RiverOutlook) {
  if (outlook.availability !== 'withheld' || outlook.id !== 'weekend') return null;
  const days = normalizeApiText(outlook.explanation).split(/\s+(?=\d{4}-\d{2}-\d{2} [—–-] )/);
  const reasons = days.map(day => /^\d{4}-\d{2}-\d{2} [—–-] (.+)$/.exec(day)?.[1]);
  if (reasons.length !== 2 || !reasons[0] || !reasons[1] || reasons[0] === reasons[1]) return null;
  return 'Conditions differ by day, so there’s no single weekend rating.';
}

function withheldLines(text: string, label: string) {
  const prefix = label + ' is hidden because ';
  if (!text.startsWith(prefix)) return datedAdvisories(text);
  const reason = text.slice(prefix.length);
  const messages: Record<string, string> = {
    'a current river reading is unavailable.': 'A current river reading is needed to rate this trip.',
    'the direct gauge is unavailable right now.': 'The route’s gauge is unavailable right now.',
    'this reach lacks a confirmed preferred range.': 'The preferred water range hasn’t been confirmed for this section.',
    'this reach only has a low-water mark, not a full working range.': 'Only the low-water mark is known. A rating needs the full paddling range.',
    'forecast coverage for that window is unavailable. Check dates, air temperature, wind, rain and storm risk.':
      'The forecast doesn’t cover this window. Check dates, air temperature, wind, rain and storm risk.',
  };
  const evidence = /^today's evidence strength is only (\d+)\/100\.$/.exec(reason);
  if (evidence) return ['There isn’t enough reliable information to rate this trip.'];
  return [Object.hasOwn(messages, reason) ? messages[reason] : text];
}

// Group identical dated advisories, keeping each day's low attached to its date.
// If any other wording differs, keep the days separate.
function datedAdvisories(text: string) {
  const lines = text.split(/\s+(?=\d{4}-\d{2}-\d{2} [—–-] )/);
  const days = lines.map(line => /^(\d{4}-\d{2}-\d{2}) [—–-] (.+)$/.exec(line));
  if (days.length !== 2 || !days[0] || !days[1]) return lines;
  const [first, second] = days;
  const low = /Forecast low (-?\d+(?:\.\d+)?°F)\. /;
  const common = first[2].replace(low, '');
  if (common !== second[2].replace(low, '')) return lines;
  const lows = [first, second].map(day => day[2].match(low)?.[1]);
  if (!lows.every(Boolean)) return lines;
  return [[first, second].map((day, i) => day[1] + ' low ' + lows[i]).join(' · '), common];
}

// The API supplies one narrative. Shorten only known template phrases, leaving
// site-specific warnings, access limits and unfamiliar wording in the summary.
export function forecastLines(outlook: RiverOutlook) {
  return summaryLines(outlook).map(line => forecastCopy(line)
    .replaceAll('Assessed window: 10 a.m. to 4 p.m. local time.', '10 AM–4 PM local time.')
    .replaceAll('Current water temperature unknown.', 'Water temperature unknown.')
    .replace(/Freezing air during the trip\. Forecast low (-?\d+(?:\.\d+)?°F)\./g, 'Freezing air · Low $1.'));
}

function summaryLines(outlook: RiverOutlook) {
  const text = normalizeApiText(outlook.explanation);
  if (outlook.availability !== 'available') {
    return withheldLines(text, normalizeApiText(outlook.label));
  }

  const timing = outlook.id === 'tomorrow'
    ? 'Tomorrow is an early read, not a promise.'
    : 'Re-check this before you commit to the drive.';
  const weather = normalizeApiText(outlook.label) + ': ';
  const start = text.lastIndexOf(weather);
  const end = text.indexOf(timing, start);
  if (start < 0 || end < start + weather.length) return [text];

  const context = text.slice(0, start).trim()
    .replace(/Gauge is steady enough that today's ([a-z -]+) call should not shift much on its own\.$/i, 'Gauge steady ($1 today).')
    .replace('Gauge is still rising, which tends to improve low days and worsen high days.', 'Gauge rising.')
    .replace('Gauge is falling, which tends to improve high days and worsen low days.', 'Gauge falling.');
  const conditions = text.slice(start + weather.length, end).trim()
    .replace('No thunderstorm signal is showing', 'No thunderstorm signal')
    .replace('Storm signal is present', 'Storm risk')
    .replace(/, (?=\d+% rain chance|winds up to|gusts to)/g, ' · ');
  const qualifier = text.slice(end + timing.length).trim()
    .replace('A scoring limit shapes this range. Actual conditions remain uncertain.', 'Score range limited. Conditions uncertain.');
  const winter = normalizeApiText(outlook.winter?.reason);
  const separateWinter = winter && context.startsWith(winter);
  return [
    ...(separateWinter ? [winter, context.slice(winter.length).trim()] : [context]),
    conditions,
    qualifier,
  ].filter(Boolean);
}
