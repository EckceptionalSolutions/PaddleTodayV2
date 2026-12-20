import { research } from './sources.mjs';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { rivers } from '../../src/data/rivers.ts';
import { riverOutfitterReviews } from '../../src/data/river-outfitters.ts';
import { routeEmbedSnippet, routeEmbedUrl, embedOptions } from '../../src/lib/route-embed.ts';

const origin = 'https://paddletoday.com';
export function catalog() {
  const leads = new Map();
  const bySlug = new Map(rivers.map((r) => [r.slug, r]));
  for (const review of Object.values(riverOutfitterReviews)) {
    for (const operator of review.outfitters ?? []) {
      for (const slug of operator.routes) {
        const r = bySlug.get(slug);
        if (!r || !['Florida', 'Texas'].includes(r.state) || r.scoreEligibility === 'planning') continue;
        const tag = operator.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 64)
          .replace(/-$/, '');
        const lead = leads.get(tag) ?? {
          tag,
          name: operator.name,
          state: r.state,
          url: operator.url,
          routes: [],
        };
        if (lead.name !== operator.name) throw new Error('Partner tag collision: ' + tag);
        if (lead.routes.some((t) => t.slug === slug)) continue;
        const url = routeEmbedUrl(origin, slug, embedOptions(new URLSearchParams({ partner: tag })));
        const snippet = routeEmbedSnippet(url, r.name + ' · ' + r.reach);
        url.searchParams.set('preview', '1');
        lead.routes.push({
          slug,
          river: r.name,
          reach: r.reach,
          station: r.gaugeSource.id,
          kind: r.gaugeSource.kind,
          trails: r.sourceLinks
            ?.map((s) => s.url)
            .filter((url) => url?.startsWith('https://tpwd.texas.gov/boating/paddling-trails/')),
          source: operator.url,
          sources: operator.sources ?? [],
          service: operator.service,
          reviewed: review.reviewedOn,
          preview: url.href,
          snippet,
          page: origin + '/rivers/' + slug + '/',
        });
        leads.set(tag, lead);
      }
    }
  }
  return [...leads.values()];
}

async function checkCard(browser, r, dir) {
  const page = await browser.newPage({
    viewport: { width: 395, height: 800 },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  try {
    page.setDefaultTimeout(18000);
    const details = page
      .waitForResponse((res) => res.url().includes(r.slug) && res.request().resourceType() === 'fetch')
      .then((res) => res.json())
      .catch(() => null);
    const response = await page.goto(r.preview, { waitUntil: 'domcontentloaded', timeout: 28000 });
    if (!response?.ok() || page.url() !== r.preview) throw new Error('Published card unavailable');
    await page.locator('[data-reading-status]:not([data-state="loading"])').first().waitFor();
    const data = (await details)?.result;
    const text = async (selector) => (await page.locator(selector).first().textContent())?.trim();
    const score = await text('[data-score-value]');
    const state = await page.locator('[data-reading-status]').getAttribute('data-state');
    const live =
      state === 'live' &&
      data?.river?.slug === r.slug &&
      data.gauge?.sourceId === r.station &&
      /^\d+$/.test(score) &&
      data.score === Number(score) &&
      data.gauge.current != null;
    const image = r.slug + '.png';
    await page.screenshot({ path: join(dir, image), fullPage: true, timeout: 12000 });
    return {
      live,
      state,
      score,
      label: await text('[data-score-label]'),
      observed: data?.gauge?.observedAt,
      generated: data?.generatedAt,
      station: data?.gauge?.sourceId,
      image,
      checked: new Date().toISOString(),
      reason: live ? '' : 'Check score, reading freshness, route and gauge before review.',
    };
  } catch (e) {
    return {
      live: false,
      checked: new Date().toISOString(),
      reason: String(e.message).split('\n')[0].slice(0, 160),
    };
  } finally {
    await page.close();
  }
}

export async function discover(dir) {
  const leads = catalog();
  const cards = leads.flatMap((l) => l.routes);
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch();
  try {
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (cards.length) {
          const r = cards.shift();
          r.check = await checkCard(browser, r, dir);
          console.log(r.slug, r.check.live, r.check.state, r.check.station, r.check.score, r.check.reason);
        }
      }),
    );
  } finally {
    await browser.close();
  }
  return research(leads);
}
