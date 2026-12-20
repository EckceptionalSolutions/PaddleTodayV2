// Only read public pages referenced by the catalog. Never request a link extracted from the page.
export function textOf(html) {
  return html
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(?:x27|39);|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function rentals(html) {
  const section = html.split(/<h2[^>]*\bid=["']rentals["'][^>]*>/i)[1]?.split(/<h2\b|<\/article/i)[0] ?? '';
  return section
    .split(/<h3\b[^>]*>/i)
    .slice(1)
    .map((part) => {
      const [head, info = ''] = part.split(/<\/h3>/i);
      return { name: textOf(head).slice(0, 100), detail: textOf(info).slice(0, 380) };
    })
    .filter((r) => r.name.length > 3 && r.detail && !/no (rental|shuttle)|no known/i.test(r.name));
}
async function htmlAt(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw Error('Requires HTTPS');
  const res = await fetch(u, { signal: AbortSignal.timeout(12000), redirect: 'error' });
  if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) throw Error('Check page manually');
  let length = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    length += chunk.length;
    if (length > 3500000) throw Error('Large page');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}
export async function research(leads) {
  const queue = [...leads];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) {
        const lead = queue.shift();
        try {
          const html = await htmlAt(lead.url);
          const body = textOf(html);
          const platform = /wp-content\//i.test(html)
            ? 'WordPress'
            : /wixstatic/i.test(html)
              ? 'Wix'
              : /squarespace/i.test(html)
                ? 'Squarespace'
                : 'Unknown';
          const season = body.match(
            /.{0,35}\b(?:year[- ]round|closed for the season|winter hours|off-season)\b.{0,75}/i,
          )?.[0];
          const emails = [...new Set(body.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,15}\b/gi) ?? [])].slice(
            0,
            4,
          );
          lead.findings = { platform, season, emails, checked: new Date().toISOString() };
        } catch {
          lead.findings = { manual: true, checked: new Date().toISOString() };
        }
      }
    }),
  );
  // Official trail directories can identify additional providers, but don't prove specific endpoints.
  const seen = new Map(leads.map((l) => [l.name.toLowerCase(), l]));
  const lookup = new Map();
  for (const l of leads)
    for (const r of l.routes)
      for (const url of [r.source, ...r.sources, ...(r.trails ?? [])]) {
        if (url.startsWith('https://tpwd.texas.gov/boating/paddling-trails/')) lookup.set(url, r.river);
      }
  for (const [url, river] of lookup) {
    try {
      for (const row of rentals(await htmlAt(url))) {
        const tag = row.name
          .toLowerCase()
          .replace(/,?\s+(llc|inc)\.?$/, '')
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 64)
          .replace(/-$/, '');
        if (!tag || seen.has(row.name.toLowerCase()) || leads.some((l) => l.tag === tag)) continue;
        const lead = {
          tag,
          name: row.name,
          state: 'Texas',
          url,
          routes: [],
          directory: river + ' · ' + row.detail,
        };
        seen.set(row.name.toLowerCase(), lead);
        leads.push(lead);
      }
    } catch {
      console.warn('Directory unavailable', url);
    }
  }
  return leads;
}
