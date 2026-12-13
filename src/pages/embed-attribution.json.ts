import { listRivers } from '../lib/rivers';

export const prerender = true;

// Public identifiers only. The tracker may never promote arbitrary URL text to a tag.
export function GET() {
  const partners = String(import.meta.env.PUBLIC_EMBED_PARTNERS ?? '').split(',')
    .map(value => value.trim()).filter(value => /^[a-z0-9][a-z0-9-]{0,63}$/.test(value));
  return Response.json({ partners, routes: listRivers().map(route => route.slug) });
}
