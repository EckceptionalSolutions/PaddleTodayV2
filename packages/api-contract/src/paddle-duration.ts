const number = '\\d+(?:\\.\\d+)?';
const unit = '(hours?|hrs?|h|minutes?|mins?|m)\\b';
const duration = new RegExp(`(${number})\\s*(?:(?:on-water|daylight)\\s+)?${unit}(?:\\s*(${number})\\s*(?:minutes?|mins?|m)\\b)?`, 'i');
const plainHours = new RegExp(`^(?:about\\s+|~\\s*)?(${number})(?:\\s*(?:to|[-–—])\\s*(${number}))?$`, 'i');
const rangeStart = new RegExp(`(${number})\\s*(?:to|[-–—])\\s*$`, 'i');
const rangeEnd = new RegExp(`^(${number})(?=$|[\\s,.;])`);

/** A compact duration must retain scope and any warning against treating it as a deadline. */
export function formatPaddleTimeLabel(value: string | null | undefined, style: 'web' | 'mobile' = 'web'): string {
  const text = value?.trim() ?? '';
  if (!text) return '';
  const scope = /^full route:\s*/i.exec(text)?.[0] ?? '';
  const estimate = text.slice(scope.length);
  // Explicit limits are not conventional ranges. Keep their direction and units.
  const limits = /\b(?:at least|at most|up to|under|over|less than|more than|minimum|maximum)\b|\d\s*\+|\b(?:hours?|hrs?|minutes?|mins?)\s*\+/i;
  if (limits.test(estimate.replace(/\badd up to\b/gi, ''))) {
    const upper = /^(?:under|less than|up to|at most)\s+\d+(?:\.\d+)?\s+(?:hours?|hrs?|minutes?|mins?)\b/i.exec(estimate);
    if (upper && extraTime.test(estimate) && !/\b(?:to|or|and)\s+\d/i.test(estimate.slice(upper[0].length))) {
      return scope + qualifyPaddleTime(upper[0], estimate);
    }
    return text;
  }
  const range = parsePaddleTimeHours(estimate);
  if (!range) return style === 'mobile' ? text : text.split(/[;,]/)[0].trim();

  const { min, max } = range;
  let label: string;
  if (style === 'mobile') {
    label = min === max ? clockDuration(min) : clockDuration(min) + '–' + clockDuration(max);
  } else {
    const scale = max <= 1 ? 60 : 1;
    const low = Number((min * scale).toFixed(2));
    const high = Number((max * scale).toFixed(2));
    label = 'About ' + (low === high ? low : low + '–' + high) + (max <= 1 ? ' min' : ' hr');
  }
  return scope + qualifyPaddleTime(label, estimate);
}

export function qualifyPaddleTime(label: string, estimate: string) {
  if (/\b(?:or more|longer|more time)\b/i.test(estimate)) label += ' or more';
  if (/\bone[- ]way\b/i.test(estimate)) label += ' one way';
  if (/\b(?:overnight|multi[- ]?day|days)\b/i.test(estimate)) label += ' · check overnight needs';
  else if (/\bfull day\b/i.test(estimate)) label += ' · full day';
  if (extraTime.test(estimate) && !label.includes('or more')) label += ' · add time';
  return label;
}

const extraTime = /\b(?:plus|add (?:extra )?time|additional time|extra time)\b/i;

function clockDuration(hours: number) {
  const minutes = Math.round(hours * 60);
  const whole = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return whole ? whole + 'h' + (remaining ? ' ' + remaining + 'm' : '') : minutes + 'm';
}

/** Read a paddling-time label without treating minute values as hours. */
export function parsePaddleTimeHours(value: string | null | undefined): { min: number; max: number } | null {
  const text = String(value ?? '').trim();
  const first = duration.exec(text);
  if (!first) {
    // Preserve plain hour ranges, but do not infer hours from unrelated prose.
    const plain = plainHours.exec(text);
    return plain ? orderedRange(Number(plain[1]), Number(plain[2] ?? plain[1])) : null;
  }
  const isMinutes = (label: string) => /^m/i.test(label);
  const hours = (match: RegExpExecArray) => Number(match[1]) / (isMinutes(match[2]) ? 60 : 1) + Number(match[3] ?? 0) / 60;
  const firstHours = hours(first);
  const prefix = text.slice(0, first.index);
  const sharedUnitStart = rangeStart.exec(prefix);
  if (sharedUnitStart) return orderedRange(Number(sharedUnitStart[1]) / (isMinutes(first[2]) ? 60 : 1), firstHours);

  const remainder = text.slice(first.index + first[0].length);
  const separator = /^\s*(?:to\b|[-–—])\s*/i.exec(remainder);
  if (!separator) return orderedRange(firstHours, firstHours);
  const tail = remainder.slice(separator[0].length);
  const second = duration.exec(tail);
  if (second?.index === 0) return orderedRange(firstHours, hours(second));
  const sharedUnitEnd = rangeEnd.exec(tail);
  return sharedUnitEnd ? orderedRange(firstHours, Number(sharedUnitEnd[1]) / (isMinutes(first[2]) ? 60 : 1)) : null;
}

function orderedRange(first: number, second: number) {
  return Number.isFinite(first) && Number.isFinite(second) && first > 0 && second > 0
    ? { min: Math.min(first, second), max: Math.max(first, second) }
    : null;
}

/** A published paddle estimate can exclude shuttle time. It cannot cap a longer possible paddle. */
export function boundedPaddleTimeHours(label: string | null | undefined) {
  if (!label || /\b(?:overnight|multi[- ]?day|days|at least|more than|minimum|or more|over|longer|more time|full day)\b|\d\s*\+|\b(?:hours?|hrs?|minutes?|mins?)\s*\+/i.test(label)) return null;
  return parsePaddleTimeHours(label);
}

export function segmentPaddleMinutes(
  hours: ReturnType<typeof boundedPaddleTimeHours>, fullMiles: number, selectedMiles: number,
) {
  if (!hours || !Number.isFinite(fullMiles) || !Number.isFinite(selectedMiles)
    || selectedMiles <= 0 || selectedMiles > fullMiles) return null;
  const ratio = selectedMiles / fullMiles;
  return {
    min: Math.max(1, Math.round(hours.min * ratio * 60)),
    max: Math.max(1, Math.ceil(hours.max * ratio * 60 - 1e-9)),
  };
}

/** A strict time budget also excludes known extra time outside the paddle estimate. */
export function fitsPaddleTimeLimit(label: string, max: number) {
  if (extraTime.test(label)) return false;
  const hours = boundedPaddleTimeHours(label);
  return !!hours && hours.max <= max;
}
