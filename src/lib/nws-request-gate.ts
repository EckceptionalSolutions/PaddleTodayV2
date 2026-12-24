import { retryAfterMs } from './retry-after';

// Smooth catalog-wide fan-out. NWS does not publish a numeric rate limit.
const START_INTERVAL_MS = 100;
const SHORT_COOLDOWN_MS = 5_000;
const MAX_QUEUE_COOLDOWN_MS = 30_000;
const SCHEDULED_LONG_WAIT_MS = 90_000;

export class NwsCooldownError extends Error {
  constructor() { super('NWS requests deferred during provider cooldown'); }
}

export function createNwsRequestGate() {
  // Only the one-shot Azure worker sets this marker. Its queue can wait out
  // a minute-long refusal once without delaying interactive API calls.
  let longWaitRemaining = process.env.USGS_SCORING_WORK === 'scheduled' ? SCHEDULED_LONG_WAIT_MS : 0;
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
          if (wait > longWaitRemaining) throw new NwsCooldownError();
          // Only the head of the queue sleeps. Charge the whole worker once.
          longWaitRemaining -= wait;
          console.warn(`[snapshots] NWS cooldown waitMs=${wait} remainingLongWaitMs=${longWaitRemaining}`);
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
    // Always honor a longer cooldown supplied by NWS.
    const delay = refusedWaves >= 3 ? 60_000 : SHORT_COOLDOWN_MS;
    cooldownUntil = Math.max(cooldownUntil, now + delay, now + (retryAfterMs(response.headers.get('retry-after'), now) ?? 0));
  }

  return { acquire, observe };
}
