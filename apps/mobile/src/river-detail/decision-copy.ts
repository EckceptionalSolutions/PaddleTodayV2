import { formatTimestamp, normalizeApiText } from '../lib/format';

// Only drop complete, identical sentences within the same decision. In
// particular, don't split decimal readings, initials, or times such as 4 p.m.
export function decisionCopy(value: string, alreadyShown: string[] = []) {
  const text = normalizeApiText(value);
  const seen = new Set<string>();
  function sentences(line: string) {
    const result: string[] = [];
    let start = 0;
    for (const match of line.matchAll(/[.!?]\s+(?=[A-Z0-9])/g)) {
      const end = match.index + 1;
      const sentence = line.slice(start, end);
      if (/\b(?:[a-z]|a\.m|p\.m|st|mr|mrs|dr|mt|no|ft|mi|etc)\.$/i.test(sentence)) continue;
      result.push(sentence);
      start = match.index + match[0].length;
    }
    result.push(line.slice(start));
    return result;
  }
  for (const line of alreadyShown) {
    for (const sentence of sentences(line)) seen.add(sentence);
  }
  return sentences(text).filter(sentence => {
    if (seen.has(sentence)) return false;
    seen.add(sentence);
    return true;
  }).join(' ');
}

export function observationTimes(gauge: string | null | undefined, weather: string | null | undefined, now: number, exact: boolean) {
  function label(source: string, value: string | null | undefined) {
    const time = value ? Date.parse(value) : NaN;
    if (!Number.isFinite(time)) return source + ' time unavailable';
    if (exact || time > now) return source + ' observed ' + formatTimestamp(value);
    const minutes = Math.floor((now - time) / 60_000);
    if (!minutes) return source + ' just now';
    const hours = Math.floor(minutes / 60);
    const age = [hours && hours + 'h', minutes % 60 && minutes % 60 + 'm'].filter(Boolean).join(' ');
    return source + ' ' + age + ' ago';
  }
  if (gauge && gauge === weather && Number.isFinite(Date.parse(gauge))) return label('Gauge and weather', gauge);
  return label('Gauge', gauge) + ' · ' + label('Weather', weather);
}
