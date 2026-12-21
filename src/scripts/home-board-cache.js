import { assessmentDeadline } from '@paddletoday/api-contract';
import { readCachedPayload, writeCachedPayload } from './client-cache.js';
import { ageBoardSnapshot } from './board-snapshot-age.js';

const nationwideKey = 'river-summary:v2';
const nearbyKey = 'home-nearby-summary:v1';

// Round to a regional center. The farthest corner of a one-degree cell
// lies within 50 miles, so local filtering still includes boundary routes.
export function homeRequestArea(location, radiusMiles) {
  return location ? {
    latitude: Math.round(location.latitude),
    longitude: Math.round(location.longitude),
    radiusMiles: radiusMiles + 50,
  } : undefined;
}

export function areaCovers(area, requested) {
  return !area || Boolean(requested && area.latitude === requested.latitude &&
    area.longitude === requested.longitude && area.radiusMiles >= requested.radiusMiles);
}

export function readHomeSnapshot(area) {
  const nearby = area && readCachedPayload(nearbyKey);
  const national = readCachedPayload(nationwideKey);
  if (nearby?.payload?.scope && areaCovers(nearby.payload.scope, area) &&
      nearby.fetchedAt >= (national?.fetchedAt ?? 0)) return ageBoardSnapshot(nearby);
  return ageBoardSnapshot(national);
}

// Keep one large response per kind. Cache Storage can hold the nationwide
// JSON when it exceeds the browser's synchronous localStorage quota.
const cacheName = 'paddletoday-home-boards-v1';
const slot = nearby => nearby ? '/__home-cache/nearby' : '/__home-cache/nationwide';
export async function readLargeHomeSnapshot(area) {
  try {
    const cache = await caches.open(cacheName);
    let latest = null;
    for (const nearby of area ? [true, false] : [false]) {
      const response = await cache.match(slot(nearby));
      if (!response) continue;
      const entry = await response.json();
      if (areaCovers(entry.payload.scope, area) && entry.fetchedAt > (latest?.fetchedAt ?? 0)) latest = entry;
    }
    return ageBoardSnapshot(latest);
  } catch { /* Storage can be unavailable in private browsing. */ }
  return null;
}

export async function writeHomeSnapshot(payload) {
  const nearby = payload.scope?.kind === 'nearby';
  if (writeCachedPayload(nearby ? nearbyKey : nationwideKey, payload)) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(slot(nearby), Response.json({ fetchedAt: Date.now(), payload }));
  } catch { /* Routes on screen remain usable when storage is unavailable. */ }
}

// An open tab can outlive individual observations before the next network
// request. The render callback selects the next deadline from the current area.
export function createHomeExpiryTimer(render) {
  let timer;
  let deadline;

  function recheck() {
    if (!Number.isFinite(deadline)) return;
    clearTimeout(timer);
    const remaining = deadline - Date.now();
    if (remaining > 0) {
      timer = setTimeout(recheck, Math.min(remaining, 2_147_483_647));
    } else {
      deadline = undefined;
      render();
    }
  }

  function schedule(routes) {
    clearTimeout(timer);
    const now = Date.now();
    deadline = Infinity;
    for (const route of routes) {
      const time = assessmentDeadline(route);
      if (time > now && time < deadline) deadline = time;
    }
    if (Number.isFinite(deadline)) timer = setTimeout(recheck, Math.min(deadline - now, 2_147_483_647));
  }

  return { schedule, recheck };
}
