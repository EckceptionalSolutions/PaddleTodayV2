// Some browsers separate anonymous entries from the cache used by ordinary
// links. Only probe automatically where cache-only reads have been verified.
const options = { mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer' } as const;
type Credentials = 'omit' | 'same-origin';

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

async function withdrawn(response: Response) {
  return response.status === 404 && response.headers.get('content-type')?.includes('application/json')
    && (await response.json()).error === 'not_found';
}

async function replace(path: string, credentials: Credentials, retired: boolean) {
  try {
    const signal = AbortSignal.timeout(15000);
    if (retired) {
      // Avoid renewing the disputed file during a staggered deployment.
      const check = await fetch(path, { ...options, credentials: 'omit', cache: 'no-store', signal });
      if (!await withdrawn(check)) return false;
    }
    const fresh = await fetch(path, { ...options, credentials, cache: 'reload', signal });
    if (retired) return Boolean(await withdrawn(fresh));
    if (!fresh.ok || !fresh.headers.get('content-type')?.startsWith('application/gpx+xml')
      || fresh.headers.get('cache-control')?.includes('max-age=86400')) return false;
    await fresh.arrayBuffer();
    return true;
  } catch {
    return false;
  }
}

export async function refreshLegacyGpx(paths: string[], notice: Element, status: 'corrected' | 'withdrawn') {
  const retired = status === 'withdrawn';
  // WebKit can report "only-if-cached" yet issue a credentialed request on
  // a miss. Keep Safari, iOS browser variants and unknown clients opt-in.
  const canProbe = /\b(?:(?:Headless)?Chrome|Firefox)\/\d+/.test(navigator.userAgent);
  const pending = canProbe ? await Promise.all(paths.map(async path => {
    if (await hasOldFile(path, 'omit')) await replace(path, 'omit', retired);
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
      await replace(path, 'same-origin', retired) && (!canProbe || !await hasOldFile(path, 'same-origin'))));
    if (checks.every(Boolean)) {
      note.textContent = retired ? ' Old links checked. Discard any saved copies.' : ' Links checked. Replace files saved on your device.';
      button.remove();
    } else {
      note.textContent = ' Could not verify all links. Avoid old bookmarks. ';
      button.disabled = false;
    }
  });
}
