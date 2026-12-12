import { isTripId, isTripToken } from '@paddletoday/api-contract';
import { incomingEmailLink } from './incoming-email-link';

/** Map verified website links without changing unrelated custom-scheme/internal links. */
export function incomingRouteLink(path: string): string {
  const emailLink = incomingEmailLink(path);
  if (emailLink) return '/sign-in?returnTo=%2Faccount&emailLink=' + encodeURIComponent(emailLink);
  try {
    const tripLink = path.replace(/^paddletoday:\/{2,3}trips(?=[/?#]|$)/i, '/trips');
    const url = new URL(tripLink, 'https://paddletoday.com');
    if (url.protocol !== 'https:' || url.host !== 'paddletoday.com') return path;
    if (/^\/trips\/?$/.test(url.pathname)) {
      const fragment = new URLSearchParams(url.hash.slice(1));
      const fields = (key: string) => [...url.searchParams.getAll(key), ...fragment.getAll(key)];
      const ids = fields('id');
      const views = fields('view');
      const invites = fields('invite');
      if (!views.length && !invites.length) return ids.length === 1 && isTripId(ids[0]) ? '/trips?id=' + ids[0] : '/trips';
      const token = views[0] ?? invites[0];
      if (url.username || url.password || ids.length !== 1 || !isTripId(ids[0])
        || views.length + invites.length !== 1 || !isTripToken(token)) return '/trips?shared=invalid';
      return '/trips?id=' + ids[0] + (views.length ? '&view=' : '&invite=') + token;
    }
    const match = /^\/rivers\/([a-z0-9-]+)\/?$/.exec(url.pathname);
    if (!match) return path;
    url.searchParams.delete('openApp');
    const query = url.searchParams.toString();
    return `/river/${match[1]}${query ? `?${query}` : ''}${url.hash}`;
  } catch {
    return path;
  }
}
