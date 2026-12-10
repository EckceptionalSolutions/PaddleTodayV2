import { retryAfterMs } from './retry-after';

// Smooth catalog-wide fan-out. NWS does not publish a numeric rate limit.
const START_INTERVAL_MS = 100;
const SHORT_COOLDOWN_MS = 5_000;
const MAX_QUEUE_COOLDOWN_MS = 30_000;

export function createNwsRequestGate() {
  let nextStart = 0;
  let cooldownUntil = 0;
  let refusedWaves = 0;
  let turn = Promise.resolve();

  function acquire() {
    const slot = turn.then(async () => {
      // An in-flight request can extend the cooldown while this slot is waiting.
      for (;;) {
        const now = Date.now();
        const wait = Math.max(nextStart, cooldownUntil) - now;
        if (wait <= 0) {
          nextStart = now + START_INTERVAL_MS;
          return;
        }
        if (cooldownUntil - now > MAX_QUEUE_COOLDOWN_MS) {
          throw new Error('NWS requests deferred during provider cooldown');
        }
        await new Promise(resolve => setTimeout(resolve, wait));
      }
    });
    turn = slot.catch(() => {});
    return slot;
  }

  function observe(response: Response, startedAt: number) {
    if (response.status !== 403 && response.status !== 429) {
      if (response.ok && startedAt >= cooldownUntil) refusedWaves = 0;
      return;
    }

    const now = Date.now();
    if (startedAt >= cooldownUntil) refusedWaves++;
    // Fail promptly during a persistent refusal so a capture can preserve the
    // prior publication. Always honor a longer cooldown supplied by NWS.
    const delay = refusedWaves >= 3 ? 60_000 : SHORT_COOLDOWN_MS;
    cooldownUntil = Math.max(cooldownUntil, now + delay, now + (retryAfterMs(response.headers.get('retry-after'), now) ?? 0));
  }

  return { acquire, observe };
}
