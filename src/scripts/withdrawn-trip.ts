import { westForkSlug, westForkGpxPaths } from '../data/routes/bruneau-holds.js';

// The public GPX used to be cacheable for 24 hours. A normal visit to the
// withdrawn route never revalidates those files, even when the API now refuses them.
async function retireCachedDownload(path: string) {
  const options = { mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' } as const;
  try {
    const probe = new Request(path, { ...options, cache: 'only-if-cached' });
    if (probe.cache !== 'only-if-cached') return;
    const cached = await fetch(probe);
    if (!cached.ok || !cached.headers.get('content-type')?.startsWith('application/gpx+xml')) return;
    await cached.body?.cancel();

    // During a staggered deployment, avoid renewing a legacy 200 for another day.
    const signal = AbortSignal.timeout(15000);
    const check = await fetch(path, { ...options, cache: 'no-store', signal });
    if (check.status !== 404 || !check.headers.get('content-type')?.includes('application/json')
      || (await check.json()).error !== 'not_found') return;
    const retired = await fetch(path, { ...options, cache: 'reload', signal });
    await retired.arrayBuffer();
  } catch {
    // A cache miss, an unsupported browser or an offline visit leaves the warning visible.
  }
}

export function showWithdrawnTrip() {
  const path = '/rivers/' + westForkSlug;
  if (location.pathname !== path && location.pathname !== path + '/') return;
  const title = document.querySelector('#not-found-title');
  const message = document.querySelector('[data-missing-description]');
  if (!title || !message) return;
  document.title = 'West Fork Bruneau trip withdrawn | Paddle Today';
  title.textContent = 'West Fork Bruneau trip withdrawn';
  message.textContent = 'The take-out marker for Rowland to Indian Hot Springs was in the wrong place. '
    + 'Do not use previously downloaded GPX files or saved directions for this trip.';
  for (const url of westForkGpxPaths) void retireCachedDownload(url);
}
