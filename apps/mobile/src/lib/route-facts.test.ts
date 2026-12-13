import { describe, expect, it } from 'vitest';
import { compactPaddleTime } from './route-facts';

describe('paddle-time chip summaries', () => {
  it('keeps ranges compact while supporting hours and minutes', () => {
    expect(compactPaddleTime('About 2 hr 30 min to 4 hr depending on wind')).toBe('2h 30m–4h');
    expect(compactPaddleTime('About 30–90 minutes including scouting')).toBe('30m–1h 30m');
  });
  it('preserves the full-route scope and open bounds even in a short chip', () => {
    expect(compactPaddleTime('Full route: 2–4 hours, longer for scouting')).toBe('Full route: 2h–4h or more');
    expect(compactPaddleTime('1–3 hours one way; allow extra time to return')).toBe('1h–3h one way · add time');
    expect(compactPaddleTime('At least 4 hours')).toBe('At least 4 hours');
    expect(compactPaddleTime('Plan 12–16 hours; plan an overnight')).toBe('12h–16h · check overnight needs');
  });
  it('does not invent a duration for prose or missing values', () => {
    expect(compactPaddleTime('Overnight trip with portages')).toBe('Overnight trip with portages');
    expect(compactPaddleTime(undefined)).toBe('');
  });
});
