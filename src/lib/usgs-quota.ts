const RESERVE = 250;
const MINUTE = 60_000;
const PROBE_URL = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?monitoring_location_id=USGS-05331000&parameter_code=00060&limit=1&f=json';

export type UsgsWork = 'optional' | 'scheduled';
export class UsgsQuotaDeferred extends Error {
  constructor() { super('Optional USGS request deferred to preserve the 250-request snapshot reserve.'); }
}

function remainingFrom(headers: Headers) {
  const value = headers.get('x-ratelimit-remaining');
  return value !== null && /^\d+$/.test(value) ? Number(value) : undefined;
}

export function usgsRetryDelayMs(value: string | null, now: number) {
  if (!value) return undefined;
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(delay) && delay > 0 ? delay : undefined;
}

export function createUsgsQuota(now = Date.now) {
  let remaining: number | undefined;
  let nextCheck = 0;
  let blockedUntil = 0;
  let pending = 0;
  let issued = 0;
  let checking: Promise<void> | undefined;

  function observe(response: Response, overlapping: boolean) {
    const time = now();
    const reported = remainingFrom(response.headers);
    if (response.status === 429) {
      remaining = 0;
      blockedUntil = Math.max(blockedUntil, time + (usgsRetryDelayMs(response.headers.get('retry-after'), time) ?? 5 * MINUTE));
    } else if (reported !== undefined) {
      const available = Math.max(0, reported - pending);
      remaining = overlapping ? Math.min(remaining ?? Infinity, available) : available;
    }
    if (reported !== undefined || response.status === 429) {
      nextCheck = time + (remaining !== undefined && remaining <= RESERVE ? 5 * MINUTE : MINUTE);
    }
  }

  async function check(key: string, fetcher: typeof fetch) {
    const started = issued;
    try {
      // A cold process cannot infer usage by other clients of the same key.
      const response = await fetcher(PROBE_URL, { headers: { 'X-Api-Key': key }, signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (response.status === 429 || (response.ok && remainingFrom(response.headers) !== undefined)) {
        observe(response, issued !== started || pending > 0);
      } else {
        remaining = undefined;
        nextCheck = now() + MINUTE;
      }
      await response.body?.cancel();
    } catch {
      remaining = undefined;
      nextCheck = now() + MINUTE;
    }
  }

  return {
    get remainingEstimate() { return remaining; },
    async acquire(work: UsgsWork, key: string, fetcher: typeof fetch) {
      if (work === 'optional') {
        if (now() < blockedUntil) throw new UsgsQuotaDeferred();
        if (now() >= nextCheck) {
          checking ??= check(key, fetcher).finally(() => { checking = undefined; });
          await checking;
        }
        if (remaining === undefined || remaining <= RESERVE || now() < blockedUntil) throw new UsgsQuotaDeferred();
      }
      const overlapped = pending > 0;
      const sequence = ++issued;
      pending++;
      if (remaining !== undefined) remaining = Math.max(0, remaining - 1);
      return (response?: Response) => {
        pending--;
        if (response) observe(response, overlapped || sequence !== issued);
      };
    },
  };
}

const quotas = new Map<string, ReturnType<typeof createUsgsQuota>>();
export function usgsQuotaRemainingEstimate() {
  const key = process.env.USGS_API_KEY?.trim();
  return key ? quotas.get(key)?.remainingEstimate : undefined;
}

export async function acquireUsgsRequest(work: UsgsWork, key: string | undefined, fetcher: typeof fetch = fetch) {
  // Anonymous tools use their own provider allowance, separate from any application key.
  if (!key) return undefined;
  let quota = quotas.get(key);
  if (!quota) {
    quota = createUsgsQuota();
    quotas.set(key, quota);
  }
  return quota.acquire(work, key, fetcher);
}
