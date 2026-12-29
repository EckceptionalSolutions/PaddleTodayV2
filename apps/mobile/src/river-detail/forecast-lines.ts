import { normalizeApiText, type RiverOutlook } from '@paddletoday/api-contract';

// The API supplies one narrative. Shorten only known template phrases, leaving
// site-specific warnings, access limits and unfamiliar wording in the summary.
export function forecastLines(outlook: RiverOutlook) {
  const text = normalizeApiText(outlook.explanation);
  if (outlook.availability !== 'available') {
    return text.split(/\s+(?=\d{4}-\d{2}-\d{2} [—–-] )/);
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
    .replace('Gauge is still rising, which tends to improve low days and worsen high days.', 'Rising gauge. Low water may improve and high water may worsen.')
    .replace('Gauge is falling, which tends to improve high days and worsen low days.', 'Falling gauge. High water may improve and low water may worsen.');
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
    [outlook.id === 'tomorrow' ? 'Early estimate.' : 'Recheck before driving.', qualifier].filter(Boolean).join(' '),
  ].filter(Boolean);
}
