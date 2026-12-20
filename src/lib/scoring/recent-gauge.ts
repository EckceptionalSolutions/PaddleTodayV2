import type { GaugeSample } from '../types';

/** Never infer a rate between observations or use an ice-affected trough. */
export function recentLow(samples: GaugeSample[], observedAt: string) {
  const end = Date.parse(observedAt);
  let low: GaugeSample | undefined;
  for (const sample of samples) {
    const age = end - Date.parse(sample?.observedAt);
    if (!(age > 0 && age <= 3 * 3600000) || sample.iceAffected || !Number.isFinite(sample.value)) continue;
    if (!low || sample.value < low.value) low = sample;
  }
  return low;
}
