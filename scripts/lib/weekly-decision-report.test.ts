import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadFirebaseAnalytics, loadMobileActivation, loadUmami, renderMarkdown, reportingWindows } from '../weekly-product-report';
import { reconcileDecisions } from './decision-reconciliation';
import { adoptionFromWeekly } from './adoption-metrics';

beforeEach(() => {
  vi.stubEnv('UMAMI_API_KEY', 'fixture');
  vi.stubEnv('METRICS_TIME_ZONE', 'America/Chicago');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const sample = { events: [['decision_viewed', '8', '5'], ['directions_opened', '2', '1'], ['directions_failed', '0', '0']],
  web: [{ x: 'decision_viewed', y: 3 }, { x: 'Open route directions', y: 4 }] };
async function dashboard(options: { rowCounts?: Record<string, number>; failed?: string[]; empty?: string[]; duplicate?: boolean; unsupported?: boolean; date?: string; defaultZone?: string; metadata?: Record<string, unknown> } = {}) {
  const windows = reportingWindows(options.date ?? '2026-12-09');
  const urls: URL[] = [];
  function reply(section: string, payload: unknown, empty: unknown = []) {
    if (options.failed?.includes(section)) return new Response('private-provider-error', { status: 503 });
    return Response.json(options.empty?.includes(section) ? empty : payload);
  }
  vi.stubGlobal('fetch', async (href: string, init: RequestInit) => {
    const url = new URL(href);
    if (url.pathname.endsWith(':runReport')) {
      const req = JSON.parse(String(init.body));
      const dim = req.dimensions?.[0]?.name;
      const section = ({eventName:'events', platform:'installs', sessionDefaultChannelGroup:'acquisition', cohort:'retention'} as Record<string,string>)[dim]
        ?? (req.dateRanges[0].startDate === windows.current.startDate ? 'current' : 'previous');
      const rows = section === 'events' ? [...sample.events, ...(options.unsupported ? [['trip_share_copied','99001','1']] : []), ...(options.duplicate ? [['directions_opened', '7', '2']] : [])]
        : section === 'retention' ? [['previous_week_acquisition', '0001', '1', '2']]
        : section === 'installs' ? [['iOS','iOS','0','0']] : section === 'acquisition' ? [['Direct','3','2','0']] : [['4','1','6','3']];
      const size = req.dimensions?.length ?? 0;
      const cells = (values: string[]) => values.map(value => ({value}));
      const metadata = options.metadata && Object.hasOwn(options.metadata,section)
        ? options.metadata[section] : {timeZone: options.defaultZone ?? 'America/Chicago'};
      const headers = { dimensionHeaders: req.dimensions, metricHeaders: req.metrics, metadata };
      return reply(section, { ...headers, rowCount: options.rowCounts?.[section] ?? rows.length, rows: rows.map(row => ({ dimensionValues: cells(row.slice(0,size)), metricValues: cells(row.slice(size)) })) }, headers);
    }
    urls.push(url);
    const type = url.searchParams.get('type') ?? 'stats';
    if (type === 'event') return reply(type, [...sample.web, ...(options.unsupported ? [{ x: 'directions_opened', y: 99002 }, { x: 'shared_itinerary_rendered', y: 99003 }] : []), ...(options.duplicate ? [{ x: 'Open route directions', y: 14 }] : [])]);
    if (type === 'stats') return reply(type, { visitors: 7 }, {});
    return reply(type, [{x: type === 'path' ? '/rivers/' : 'example.test', y: 4}]);
  });
  const firebase = await loadFirebaseAnalytics({ status: 'ready', value: 'fixture' }, windows);
  const umami = await loadUmami(windows);
  const pending = { status: 'pending' as const, reason: 'offline' };
  const report = {schemaVersion:3, generatedAt:'2026-12-09T16:00:00Z', period:{...windows,timezone:process.env.METRICS_TIME_ZONE!,note:'Fixture'}, sources:{firebase,umami,operations:pending,searchConsole:pending}};
  const markdown = renderMarkdown(report);
  return { markdown, report, urls, adoption: adoptionFromWeekly(report, new Date(report.generatedAt)) };
}

const controlledMobile = {
  mode: 'controlled', startDate: '2026-11-29', endDate: '2026-12-05', timezone: 'America/Chicago',
  rows: sample.events.map(([event, count]) => ({platform: 'mobile', event, count: Number(count)})),
};

async function activationReport(breakdown: string[][], zone = 'Etc/GMT+5', rowCount = breakdown.length) {
  vi.stubEnv('METRICS_TIME_ZONE', 'Etc/GMT+5');
  const windows = reportingWindows('2026-12-16');
  const requests: any[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    requests.push(req);
    const grouped = req.dimensions.length > 1;
    const rows = grouped ? breakdown : [['route_opened','4','2'],['directions_opened','0','0']];
    const cells = (values: string[]) => values.map(value => ({value}));
    return Response.json({ dimensionHeaders: req.dimensions, metricHeaders: req.metrics,
      metadata: { timeZone: grouped ? zone : 'Etc/GMT+5' }, rowCount: grouped ? rowCount : rows.length,
      rows: rows.map(row => ({ dimensionValues: cells(row.slice(0,-2)), metricValues: cells(row.slice(-2)) })) });
  });
  const mobileActivation = await loadMobileActivation({status:'ready',value:'private-token'}, windows.current);
  const pending = {status:'pending' as const, reason:'offline'};
  const markdown = renderMarkdown({ generatedAt:'2026-12-16T13:00:00Z', period:{...windows,note:'Fixture'},
    sources:{mobileActivation, firebase:pending, umami:pending, searchConsole:pending, operations:pending} });
  return { requests, mobileActivation, markdown };
}

const activationRow = ['Android','1.1.8','route_opened','3','2'];
it('filters first sessions to the reported app week and measures overall users independently of versions', async () => {
  const { requests, mobileActivation, markdown } = await activationReport([
    activationRow, ['Android','1.1.9','route_opened','1','1'],
  ]);
  expect(requests).toHaveLength(2);
  for (const request of requests) {
    expect(request.dateRanges).toEqual([{startDate:'2026-12-06',endDate:'2026-12-12'}]);
    const filters = request.dimensionFilter.andGroup.expressions.map((entry:any) => entry.filter);
    expect(filters[0].inListFilter.values).toEqual(['20261206','20261207','20261208','20261209','20261210','20261211','20261212']);
    expect(filters[0].fieldName).toBe('firstSessionDate');
    expect(filters[1]).toMatchObject({fieldName:'platform',inListFilter:{values:['Android','iOS']}});
    expect(request.dimensions.map((dim:any) => dim.name)).not.toContain('firstSessionDate');
  }
  expect(markdown).toContain('| All versions | route_opened | 4 | 2 |');
  expect(markdown).toContain('| All versions | directions_opened | 0 | 0 |');
  expect(markdown).toContain('| Android 1.1.8 | route_opened | 3 | 2 |');
  expect(markdown).toContain('| All versions | route_save_added | — | — |');
  expect(markdown).toContain('guest path');
  expect(JSON.stringify(mobileActivation)).not.toContain('private-token');
});

it('makes no activation requests without access and never treats missing data as zero', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const token = {status:'pending' as const, reason:'offline'};
  expect(await loadMobileActivation(token, reportingWindows('2026-12-16').current)).toEqual(token);
  expect(fetch).not.toHaveBeenCalled();
  const {mobileActivation} = await activationReport([]);
  expect(mobileActivation).toMatchObject({value:{coverage:{byVersion:'missing'},byVersion:[]}});
});

it.each([
  {rows:[activationRow, activationRow]}, {rows:[['Android','private-marker','route_opened','2','1']]},
  {rows:[activationRow], zone:'America/New_York'}, {rows:[activationRow], count:5},
])('keeps totals when a version table is ambiguous, invalid or incomplete', async ({rows, zone, count}) => {
  const {mobileActivation, markdown} = await activationReport(rows,zone,count);
  expect(mobileActivation).toMatchObject({status:'ready',value:{coverage:{overall:'partial',byVersion:'error'}}});
  expect(markdown).toContain('| All versions | route_opened | 4 | 2 |');
  expect(JSON.stringify({mobileActivation, markdown})).not.toContain('private-marker');
  expect(markdown).not.toContain('Android 1.1.8');
});

it.each([
  { reason: 'GA4 sampled mobile events', options: {metadata: {events: {
    timeZone: 'America/Chicago', samplingMetadatas: [{samplesReadCount:'50', samplingSpaceSize:'100'}],
  }}} },
  { reason: 'GA4 returned invalid sampling metadata', options: {metadata: {events: {
    timeZone: 'America/Chicago', samplingMetadatas: 'private-provider-marker',
  }}} },
  { reason: 'GA4 returned an incomplete mobile event table', options: {rowCounts: {events: 4}} },
])('refuses an apparent exact match when $reason', async ({options, reason}) => {
  const {report, markdown, adoption} = await dashboard(options);
  const result = reconcileDecisions(report, controlledMobile);
  expect(result.allMatched).toBe(false);
  expect(result.comparisons.map(row => row.result)).toEqual(['unknown', 'unknown', 'unknown']);
  expect(report.sources.firebase).toMatchObject({status:'ready',value:{
    coverage:{events:'error', current:'ready'}, summary:{current:{activeUsers:4}}, installs:{total:0},
  }});
  expect(markdown).toContain(reason);
  expect(JSON.stringify({report, markdown, adoption})).not.toContain('private-provider-marker');
  expect(markdown).toContain('Current route decision displayed | — | 3');
  expect(adoption.actions.directionsOpens).toEqual({mobile:null,web:4});
});

it('preserves explicit observations including zero with threshold eligibility and a limited acquisition list', async () => {
  const {report, adoption} = await dashboard({rowCounts:{acquisition:24}, metadata:{
    events:{timeZone:'America/Chicago', subjectToThresholding:true, samplingMetadatas:[]},
  }});
  expect(report.sources.firebase).toMatchObject({value:{coverage:{events:'partial', acquisition:'ready'}}});
  expect(reconcileDecisions(report, controlledMobile)).toMatchObject({matched:3, allMatched:true});
  expect(adoption.sources.mobile.eventCounts.directions_failed).toBe(0);
  expect(adoption.sources.mobile.eventCounts.route_save_added).toBeUndefined();
});

it.each([undefined, {current:'ready'}, {events:null}, {events:'private-marker'}])('withholds unverifiable v3 mobile counts even when rows remain (%j)', async coverage => {
  const {report} = await dashboard();
  const {firebase} = report.sources;
  if (firebase.status !== 'ready' || !firebase.value) throw new Error('Missing fixture');
  Object.assign(firebase.value, {coverage, corridorReach:{hubUsers:901}});
  const review = reconcileDecisions(report, controlledMobile);
  expect(review.comparisons.map(row => row.result)).toEqual(['unknown', 'unknown', 'unknown']);
  expect(adoptionFromWeekly(report).actions.directionsOpens).toEqual({mobile:null,web:4});
  const text = renderMarkdown(report);
  expect(text).toContain('Current route decision displayed | — | 3');
  expect(text).toContain('directions_failed | — | —');
  expect(text).toContain('4 active users');
  expect(text).toContain('events invalid');
  expect(text).not.toMatch(/private-marker|901 hub viewers/);
});

it('keeps a mobile zero when a web section loses its coverage', async () => {
  const {report} = await dashboard();
  const {umami} = report.sources;
  if (umami.status !== 'ready' || !umami.value) throw new Error('Missing fixture');
  Object.assign(umami.value, {coverage:{current:'ready'}, corridorReach:{hubViews:902}});
  const web = {platform:'web',event:'Open route directions',count:4};
  const result = reconcileDecisions(report, {...controlledMobile,rows:[...controlledMobile.rows,web]});
  expect(result.comparisons.map(row => row.result)).toEqual(['matched','matched','matched','unknown']);
  const text = renderMarkdown(report);
  expect(text).toContain('Current route decision displayed | 8 | —');
  expect(text).toContain('directions_failed | 0 | 0');
  expect(text).not.toContain('902 hub views');
});

it('withholds only events from a property in another zone, even at the same current offset', async () => {
  const { report, markdown, adoption } = await dashboard({metadata: {events: {timeZone: 'America/Winnipeg'}}});
  expect(report.sources.firebase).toMatchObject({status:'ready',value:{
    coverage:{events:'error', current:'ready'}, coverageReasons:{events:'GA4 time zone differs from the reporting time zone.'},
    summary:{current:{activeUsers:4}}, installs:{total:0}, retention:{value:{weekOneRate:0.5}},
  }});
  expect(markdown).toContain('Current route decision displayed | — | 3');
  expect(markdown).toContain('GA4 time zone differs from the reporting time zone.');
  expect(adoption.sources.mobile.status).toBe('error');
  expect(adoption.actions.directionsOpens).toEqual({mobile:null,web:4});
  expect(JSON.stringify({report,markdown,adoption})).not.toContain('America/Winnipeg');
});

it('rejects missing or malformed metadata independently of HTTP failures and valid event counts', async () => {
  const { report, markdown, adoption } = await dashboard({failed:['acquisition'],metadata:{
    current:undefined, previous:{timeZone:'private-provider-zone'}, installs:{timeZone:['America/Chicago']},
    retention:{timeZone:'UTC'},
  }});
  expect(report.sources.firebase).toMatchObject({status:'ready',value:{
    coverage:{current:'error',previous:'error',installs:'error',acquisition:'error',retention:'error',events:'partial'},
    coverageReasons:{current:'GA4 time zone missing or invalid.',previous:'GA4 time zone missing or invalid.',
      installs:'GA4 time zone missing or invalid.',retention:'GA4 time zone differs from the reporting time zone.'},
    summary:{activeUsersChangePercent:null}, installs:{total:null}, retention:{status:'error'},
  }});
  expect(markdown).toContain('— active users (n/a WoW)');
  expect(markdown).toContain('Current route decision displayed | 8 | 3');
  expect(markdown).not.toContain('50.0% week-1');
  expect(adoption.actions.directionsOpens).toEqual({mobile:2,web:4});
  expect(JSON.stringify({report,markdown,adoption})).not.toContain('private-provider');
});

it.each([null, {}, {timeZone:''}, {timeZone:'CST'}, {timeZone:' America/Chicago '}, {timeZone:-6}])(
  'does not treat unverified property metadata %j as a missing observation', async metadata => {
    const { report } = await dashboard({metadata:{events:metadata},empty:['events']});
    expect(report.sources.firebase).toMatchObject({value:{coverage:{events:'error'}}});
  });

it('accepts IANA aliases across DST boundaries and a configured zone other than Chicago', async () => {
  for (const [configured,reported] of [['America/Chicago','US/Central'], ['US/Pacific','America/Los_Angeles']]) {
    vi.stubEnv('METRICS_TIME_ZONE',configured);
    const { adoption, report, markdown } = await dashboard({date:'2026-03-18',defaultZone:reported});
    expect(markdown).toContain(`**Product analytics time zone:** ${configured}`);
    expect(markdown).not.toContain(reported);
    expect(adoption.actions.directionsOpens).toEqual({mobile:2,web:4});
    expect(report.sources.firebase).toMatchObject({value:{coverage:{current:'ready',previous:'ready',
      events:'partial',installs:'ready',acquisition:'ready',retention:'ready'}}});
  }
});

it('uses the fixed GA4 calendar for the whole week and rejects a regional zone with the same winter offset', async () => {
  const zone = 'Etc/GMT+5';
  vi.stubEnv('METRICS_TIME_ZONE', zone);
  const { report, urls, adoption } = await dashboard({date:'2026-11-11', defaultZone:zone});
  expect(adoption.period.timezone).toBe(zone);
  expect(report.sources.firebase.status).toBe('ready');
  const params = urls.find(url => url.searchParams.get('type') === 'event')!.searchParams;
  expect(params.get('timezone')).toBe(zone);
  expect(Number(params.get('startAt'))).toBe(Date.parse('2026-11-01T05:00:00Z'));
  expect(Number(params.get('endAt'))).toBe(Date.parse('2026-11-08T05:00:00Z') - 1);
  const mismatch = await dashboard({defaultZone:'America/New_York'});
  expect(mismatch.report.sources.firebase.status).toBe('error');
});

it('reports a sanitized provider outage if no section has a verified reporting zone', async () => {
  const { report, markdown, adoption } = await dashboard({defaultZone:'private-provider-zone'});
  expect(report.sources.firebase).toMatchObject({status:'error'});
  expect(markdown).toContain('GA4 time zone missing or invalid.');
  expect(adoption.actions.directionsOpens).toEqual({mobile:null,web:4});
  expect(JSON.stringify({report,markdown,adoption})).not.toContain('private-provider');
});

it('marks sparse event responses partial even when every returned count is valid', async () => {
  const { report, adoption, markdown } = await dashboard();
  for (const source of [report.sources.firebase, report.sources.umami]) {
    expect(source).toMatchObject({ value: { coverage: { events: 'partial' } } });
  }
  expect(markdown).toContain('events partial');
  expect(adoption.warnings.join(' ')).toMatch(/missing or ambiguous/);
  expect(adoption.sources.mobile.eventCounts.directions_failed).toBe(0);
});

it('ignores a clipboard count on mobile and claims of accepted handoff or private itinerary display on web', async () => {
  const { markdown, report, adoption } = await dashboard({ unsupported: true });
  expect(markdown).toContain('Trip copied to clipboard | n/a | —');
  expect(markdown).toContain('Map handoff succeeded | 2 | n/a');
  expect(markdown).toContain('Shared itinerary displayed | — | n/a');
  expect(JSON.stringify(report)).not.toMatch(/99001|99002|99003/);
  expect(adoption.sources.mobile.eventCounts).not.toHaveProperty('trip_share_copied');
  expect(adoption.sources.web.eventCounts).not.toHaveProperty('directions_opened');
  expect(adoption.sources.web.eventCounts).not.toHaveProperty('shared_itinerary_rendered');
});

it('rejects ambiguous legacy web counts in adoption without dropping independent evidence', async () => {
  const { report } = await dashboard();
  report.schemaVersion = 1;
  const source = report.sources.umami as any;
  delete source.value.coverage;
  source.value.conversions.push({ name: 'Open route directions', events: 17 }, { name: 'directions_opened', events: 19 });
  const summary = adoptionFromWeekly(report, new Date(report.generatedAt));
  expect(summary.actions.directionsOpens).toEqual({ mobile: 2, web: null });
  expect(summary.sources.web.eventCounts.decision_viewed).toBe(3);
  expect(summary.sources.web.eventCounts).not.toHaveProperty('directions_opened');
});

it('distinguishes web link clicks from accepted and failed app handoffs', async () => {
  const { markdown, adoption } = await dashboard();
  expect(markdown).toContain('Web directions link clicked | n/a | 4');
  expect(markdown).toContain('Map handoff succeeded | 2 | n/a');
  expect(markdown).toContain('Map handoff failed | 0 | n/a');
  expect(adoption.actions.directionsOpens).toEqual({ mobile: 2, web: 4 });
});

it('retains decision evidence and omits raw errors when neighboring requests fail', async () => {
  const { markdown, adoption, report } = await dashboard({failed:['acquisition','retention','referrer']});
  expect(markdown).toContain('Current route decision displayed | 8 | 3');
  expect(markdown).toContain('Partial');
  expect(adoption.actions.directionsOpens).toEqual({mobile:2,web:4});
  expect(JSON.stringify({report,markdown})).not.toContain('private-provider-error');
});

it('preserves healthy totals and warns adoption readers when both event requests fail', async () => {
  const { markdown, report, adoption } = await dashboard({failed:['events','event']});
  expect(markdown).toContain('4 active users');
  expect(markdown).toContain('7 visitors');
  expect(markdown).toContain('Current route decision displayed | — | —');
  expect(adoption.eventCount).toBeNull();
  expect(adoption.sources.mobile.status).toBe('error');
  expect(adoption.sources.web.status).toBe('error');
  expect(JSON.stringify(report)).not.toContain('private-provider-error');
});

it('does not convert absent weeks into zeroes, declines, or install estimates', async () => {
  const { markdown, report } = await dashboard({empty:['current','installs','retention','stats','events','event']});
  expect(report.sources.firebase).toMatchObject({value:{installs:{total:null},summary:{activeUsersChangePercent:null}}});
  expect(markdown).toContain('— active users (n/a WoW)');
  expect(markdown).toContain('— visitors (n/a WoW)');
  expect(markdown).toContain('Current route decision displayed | — | —');
  expect(markdown).not.toContain('0.0% week-1');
});

it('treats conflicting duplicate counts as unknown without dropping other outcomes', async () => {
  const { markdown, adoption } = await dashboard({duplicate:true});
  expect(adoption.actions.directionsOpens).toEqual({mobile:null,web:null});
  expect(markdown).toContain('Current route decision displayed | 8 | 3');
});

it.each([
  ['2026-03-18','2026-03-08T06:00:00.000Z','2026-03-15T04:59:59.999Z'],
  ['2026-11-11','2026-11-01T05:00:00.000Z','2026-11-08T05:59:59.999Z'],
])('uses the declared local reporting week across daylight changes for %s', async (date,start,end) => {
  const { urls } = await dashboard({date});
  const params = urls.find(url => url.searchParams.get('type') === 'event')!.searchParams;
  expect(new Date(Number(params.get('startAt'))).toISOString()).toBe(start);
  expect(new Date(Number(params.get('endAt'))).toISOString()).toBe(end);
});

it('keeps a missing web key manual and never starts a web request', async () => {
  vi.stubEnv('UMAMI_API_KEY', '');
  const { urls, adoption } = await dashboard();
  expect(urls).toHaveLength(0);
  expect(adoption.sources.web.status).toBe('manual');
  expect(adoption.actions.directionsOpens).toEqual({mobile: 2,web: null});
});

it('keeps a total outage distinct from a partially measured provider', async () => {
  const { report, markdown, adoption } = await dashboard({
    failed: ['current','previous','events','installs','acquisition','retention','event','stats','referrer','path'],
  });
  expect(report.sources.firebase.status).toBe('error');
  expect(report.sources.umami.status).toBe('error');
  expect(adoption.source).toBe('no-export-available');
  expect(adoption.eventCount).toBeNull();
  expect(markdown).not.toContain('private-provider-error');
});

it('keeps the observed zero and labels a missing web observation without losing the app count', async () => {
  const { report, markdown, adoption } = await dashboard({empty: ['event']});
  expect(markdown).toContain('Current route decision displayed | 8 | —');
  expect(report.sources.firebase).toMatchObject({value:{installs:{total:0},retention:{value:{weekOneRate:0.5}}}});
  expect(report.sources.umami).toMatchObject({value:{coverage:{events:'missing'}}});
  expect(adoption.sources.web.status).toBe('pending');
  expect(adoption.actions.directionsOpens).toEqual({mobile:2,web:null});
});

it('rejects incomplete report weeks before loading providers and permits a historical rerun', () => {
  vi.stubEnv('METRICS_TIME_ZONE', 'America/Chicago');
  const saturday = new Date('2026-12-06T05:59:59.999Z');
  expect(() => reportingWindows('2026-12-06', saturday)).toThrow();
  expect(() => reportingWindows('2026-02-30', saturday)).toThrow();
  expect(reportingWindows(undefined, saturday).current.endDate).toBe('2026-11-28');
  expect(reportingWindows('2026-12-06', new Date('2026-12-06T06:00:00Z')).current.endDate).toBe('2026-12-05');
  expect(reportingWindows('2026-11-29', saturday).current.endDate).toBe('2026-11-28');
});
