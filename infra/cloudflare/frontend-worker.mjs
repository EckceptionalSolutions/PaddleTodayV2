import { proxyApi } from './api-proxy.mjs';

const privateHeaders = {
  'cache-control': 'private, no-store',
  'cdn-cache-control': 'no-store',
  'cloudflare-cdn-cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
};

async function adminPage(request, env, path) {
  if (path !== '/admin/login/') {
    const cookie = request.headers.get('cookie') || '';
    let authenticated = false;
    if (cookie) {
      const session = await proxyApi(new Request(new URL('/api/admin/session', request.url), {
        headers: { cookie, accept: 'application/json' },
      }));
      if (session.ok) {
        const payload = await session.json().catch(() => null);
        authenticated = payload?.authenticated === true;
      }
    }
    if (!authenticated) {
      const location = path.startsWith('/admin/operations') ? '/admin/login/?page=operations' : '/admin/login/';
      return new Response(null, { status: 302, headers: { ...privateHeaders, location } });
    }
  }
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  for (const [key, value] of Object.entries(privateHeaders)) headers.set(key, value);
  return new Response(asset.body, { status: asset.status, headers });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/admin' || path.startsWith('/admin/')) return adminPage(request, env, path);
    if (path === '/api' || path.startsWith('/api/')) {
      const response = await proxyApi(request);
      if (env.FRONTEND_CANARY !== '1') return response;
      const headers = new Headers(response.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    // Asset hits normally bypass this handler. Missing frontend routes still
    // use the independent asset binding and retain the site's 404 behavior.
    return env.ASSETS.fetch(request);
  },
};
