// Some browsers separate anonymous entries from the cache used by ordinary
// links. Only probe automatically where cache-only reads have been verified.
const options = { mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer' } as const;
type Credentials = 'omit' | 'same-origin';
type Status = 'corrected' | 'withdrawn' | 'held';

async function hasOldFile(path: string, credentials: Credentials) {
  try {
    const probe = new Request(path, { ...options, credentials, cache: 'only-if-cached' });
    if (probe.cache !== 'only-if-cached') return false;
    const cached = await fetch(probe);
    const legacy = cached.ok && cached.headers.get('content-type')?.startsWith('application/gpx+xml')
      && cached.headers.get('cache-control')?.includes('max-age=86400');
    await cached.arrayBuffer();
    return Boolean(legacy);
  } catch {
    return false;
  }
}

async function confirmedRefusal(response: Response, status: 'withdrawn' | 'held') {
  const held = status === 'held';
  if (response.status !== (held ? 409 : 404) || !response.headers.get('content-type')?.includes('application/json')) return false;
  const { error } = await response.json();
  // A former landing can now be a hazard marker on a held route.
  return held ? error === 'geometry_not_found' || error === 'unverified_access_pair' : error === 'not_found';
}

async function replace(path: string, credentials: Credentials, status: Status) {
  try {
    const signal = AbortSignal.timeout(15000);
    if (status !== 'corrected') {
      // Avoid renewing the disputed file during a staggered deployment.
      const check = await fetch(path, { ...options, credentials: 'omit', cache: 'no-store', signal });
      if (!await confirmedRefusal(check, status)) return false;
    }
    const fresh = await fetch(path, { ...options, credentials, cache: 'reload', signal });
    if (status !== 'corrected') return Boolean(await confirmedRefusal(fresh, status));
    if (!fresh.ok || !fresh.headers.get('content-type')?.startsWith('application/gpx+xml')
      || fresh.headers.get('cache-control')?.includes('max-age=86400')) return false;
    await fresh.arrayBuffer();
    return true;
  } catch {
    return false;
  }
}

export async function refreshLegacyGpx(paths: string[], notice: Element, status: Status) {
  // WebKit can report "only-if-cached" yet issue a credentialed request on
  // a miss. Keep Safari, iOS browser variants and unknown clients opt-in.
  const canProbe = /\b(?:(?:Headless)?Chrome|Firefox)\/\d+/.test(navigator.userAgent);
  const pending = canProbe ? await Promise.all(paths.map(async path => {
    if (await hasOldFile(path, 'omit')) await replace(path, 'omit', status);
    return await hasOldFile(path, 'same-origin') ? path : null;
  })) : paths;
  const remaining = pending.filter((path): path is string => path !== null);
  if (!remaining.length || notice.querySelector('[data-gpx-refresh]')) return;

  const note = document.createElement('span');
  note.setAttribute('role', 'status');
  note.textContent = ' This browser may still open an old GPX from a bookmark. ';
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.gpxRefresh = '';
  button.className = 'river-link';
  button.style.minHeight = '44px';
  button.textContent = 'Refresh old GPX links';
  notice.append(note, button);
  button.addEventListener('click', async () => {
    button.disabled = true;
    note.textContent = ' Checking saved links… ';
    const checks = await Promise.all(remaining.map(async path =>
      await replace(path, 'same-origin', status) && (!canProbe || !await hasOldFile(path, 'same-origin'))));
    if (checks.every(Boolean)) {
      note.textContent = status === 'corrected' ? ' Links checked. Replace files saved on your device.' : ' Old links checked. Discard any saved copies.';
      button.remove();
    } else {
      note.textContent = ' Could not verify all links. Avoid old bookmarks. ';
      button.disabled = false;
    }
  });
}
