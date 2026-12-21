import { flowPolicy, suwanneeLeg } from '@paddletoday/api-contract';
import { research } from './sources.mjs';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { riverTripDetails } from '../../src/data/river-trip-details.ts';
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
        const trip = riverTripDetails[slug];
        const profile = r.profile;
        const policy = flowPolicy(slug);
        const suwannee = suwanneeLeg(slug);
        lead.routes.push({
          catalogHash: createHash('sha256')
            .update(JSON.stringify(suwannee ? [r, trip, suwannee] : policy ? [r, trip, policy] : [r, trip]))
            .digest('hex'),
          facts: {
            ...(policy && { policy }),
            ...(suwannee && { suwannee }),
            start: trip?.putIn ?? r.putIn,
            end: trip?.takeOut ?? r.takeOut,
            distance: trip?.logistics?.distanceLabel,
            duration: trip?.logistics?.estimatedPaddleTime,
            gauge: r.gaugeSource.siteName,
            unit: r.gaugeSource.unit,
            levels: [profile.tooLow, profile.idealMin, profile.idealMax, profile.tooHigh],
            threshold: profile.thresholdSource,
            citations: r.sourceLinks,
          },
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
          service: operator.serviceByRoute?.[slug] ?? operator.service,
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

export async function checkCard(browser, r, dir) {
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
    const layoutOK = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.links].some(
            (a) => a.pathname.startsWith('/rivers/') && a.getBoundingClientRect().width > 0,
          ),
      );
    const mobile = await layoutOK();
    const links = await page.locator('a').evaluateAll((anchors) => anchors.map((a) => a.href));
    const routeLink = links.some((url) => url.split('?')[0] === r.page);
    const gaugeLink = links.some(
      (url) => r.station === 'nwps-TELT2'
        ? url === 'https://water.noaa.gov/gauges/TELT2'
        : url.startsWith('https://waterdata.usgs.gov/') && url.includes(r.station.replace('usgs-', '')),
    );
    const policy = r.facts?.policy;
    const flowGuard = data?.flowGuard;
    const leg = r.facts?.suwannee;
    const warningVisible = async () => !leg || (await page.locator('[data-stage-warning]').isVisible()
      && (await text('[data-stage-warning]')) === leg.warning
      && (await page.locator('[data-stage-readings]').isVisible()));
    const levels = leg && (await warningVisible()) ? await text('[data-stage-readings]') : '';
    const flowVerified = leg ? (
      !!levels && flowGuard?.station === '02315500' &&
      flowGuard.action !== 'incomplete' &&
      flowGuard.stages?.some(s => s.siteId === '02315500' && s.value === data.gauge?.current) &&
      leg.stations.every(station => {
        const stage = flowGuard.stages.find(s => s.siteId === station.siteId);
        return stage && levels.includes(station.name + ' ' + (stage.value + station.offset).toFixed(2) + ' ft NAVD88');
      })
    ) :
      !!policy &&
      flowGuard?.station === policy.upstream &&
      Number.isFinite(flowGuard.cfs) &&
      flowGuard.action !== 'incomplete' &&
      links.some(
        (url) => url === 'https://waterdata.usgs.gov/monitoring-location/USGS-' + policy.upstream + '/',
      ) &&
      (await page.locator('[data-flow-reason]').isVisible()) &&
      (await text('.embed-flow')).includes(policy.hazard) &&
      (await text('[data-flow-observed]')).includes(flowGuard.cfs + ' cfs');
    const image = r.slug + '.png';
    await page.screenshot({ path: join(dir, image), fullPage: true, timeout: 12000 });
    await page.setViewportSize({ width: 1280, height: 900 });
    const desktop = await layoutOK();
    return {
      ...((policy || leg) && { flowVerified: flowVerified && await warningVisible(), flowGuard }),
      mobile,
      desktop,
      routeLink,
      gaugeLink,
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
