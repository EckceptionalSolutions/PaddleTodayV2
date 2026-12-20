// Keep the modeled spread inside the permitted score domain, including
// after a later winter cap. A binding limit shifts the interval inward.
export function forecastRange(score: number, width: number, cap: number, limited = false) {
  const min = Math.max(0, Math.min(score - width / 2, cap - width));
  const max = Math.min(cap, min + width);
  return limited || min !== score - width / 2 || max !== score + width / 2
    ? { min, max, limited: true } : { min, max };
}
