import { previousWinneboujouPair } from '@paddletoday/api-contract';

// A browser may still have the old public GPX under either of these URLs.
// Only re-fetch entries actually stored by this browser. Never download a
// file to the device, replace a saved plan, or follow a redirect.
export async function refreshWinneboujouGpx(slug: string) {
  const pair = previousWinneboujouPair(slug);
  if (!pair) return;
  const path = '/api/rivers/' + slug + '/trip.gpx';
  await Promise.all([path, path + '?' + new URLSearchParams(pair)].map(async url => {
    const options = { mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' } as const;
    try {
      const probe = new Request(url, { ...options, cache: 'only-if-cached' });
      if (probe.cache !== 'only-if-cached') return;
      const cached = await fetch(probe);
      if (!cached.ok || !cached.headers.get('content-type')?.startsWith('application/gpx+xml')) return;
      if (!cached.headers.get('cache-control')?.includes('max-age=86400')) return;
      await cached.arrayBuffer();
      // A reload writes the corrected response back to this specific cache key.
      const fresh = await fetch(url, { ...options, cache: 'reload', signal: AbortSignal.timeout(15000) });
      await fresh.arrayBuffer();
    } catch {
      // Offline, cache miss, or unsupported cache mode. The visible replacement
      // notice and the current coordinate-specific download link remain available.
    }
  }));
}
