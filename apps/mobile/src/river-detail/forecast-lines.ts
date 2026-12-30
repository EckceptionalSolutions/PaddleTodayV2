import { normalizeApiText, type RiverOutlook } from '@paddletoday/api-contract';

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
  const labels = [first, second].map((day, i) => {
    const date = new Date(day[1] + 'T12:00:00Z');
    if (!Number.isFinite(date.getTime())) return null;
    const label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return label + ' low ' + lows[i];
  });
  return labels.every(Boolean) ? [labels.join(' · '), common] : lines;
}

// The API supplies one narrative. Shorten only known template phrases, leaving
// site-specific warnings, access limits and unfamiliar wording in the summary.
export function forecastLines(outlook: RiverOutlook) {
  const text = normalizeApiText(outlook.explanation);
  if (outlook.availability !== 'available') {
    return datedAdvisories(text);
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
