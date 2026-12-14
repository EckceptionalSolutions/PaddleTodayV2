import { describe, expect, it } from 'vitest';
import { producerCommit, producerKey } from './alert-producer-inventory';
import { collectAlertCoverage, type PublicationEvent } from './alert-coverage';
import { readAreaAlertBoards, readAlertCommit, readAlertPublication, type LocalReader } from './alert-publication';
import { checkpointKey, type ShadowCheckpoint } from './alert-shadow';
import type { RiverDetailSnapshot } from './river-snapshots';
import { buildDetailBatches, DETAIL_BATCH_FORMAT } from './snapshot-detail-batches';

const minute = 60_000;
const start = Date.parse('2026-12-10T15:00Z');
const slot = start + 7 * minute;
const generated = slot + minute;
const published = generated + minute;
const stamp = new Date(generated).toISOString();
const catalog = { revision: 'abc', slugs: ['a', 'b'] };
const prefix = 'archive/' + generated + '/';
const history = 'history/' + start / 3_600_000 + '.json';

async function fixture(batched = false) {
  const files = new Map<string, unknown>();
  const reader: LocalReader = {
    kind: 'local',
    async readJson<T>(name: string) { return structuredClone(files.get(name) ?? null) as T | null; },
  };
  const routes = catalog.slugs.map(slug => ({
    generatedAt: stamp, river: { slug }, rating: 'Good', score: 88, readiness: { status: 'ready' },
    liveData: { overall: 'live' }, confidence: { label: 'High' },
  } as RiverDetailSnapshot['result']));
  const summary = { generatedAt: stamp, riverCount: 2, rivers: structuredClone(routes),
    catalog: { revision: 'abc', scoredRoutes: 2 }, detailLayout: batched ? DETAIL_BATCH_FORMAT : undefined };
  files.set(prefix + 'summary.json', summary);
  if (batched) {
    for (const batch of buildDetailBatches(routes, stamp)) {
      files.set(prefix + DETAIL_BATCH_FORMAT + '/' + String(batch.bucket).padStart(2, '0') + '.json', batch);
    }
  } else {
    for (const result of routes) files.set(prefix + 'details/' + result.river.slug + '.json', { generatedAt: stamp, result });
  }
  const raw: LocalReader = { kind: 'local', readJson: name => reader.readJson(prefix + name) };
  const { manifest } = await readAlertPublication(raw, catalog, generated);
  const event: PublicationEvent = { slot, generated, published, manifest, recipients: 0 };
  const inventory = { slot, closedAt: slot + 30 * minute, commitCount: 1, commits: [producerCommit(summary, published, 0)] };
  files.set(producerKey(slot), inventory);
  const next = slot + 30 * minute;
  files.set(producerKey(next), { slot: next, closedAt: next + 30 * minute, commitCount: 0, commits: [] });
  files.set('publications.json', [event]);
  files.set(history, { generated, recordedAt: published });
  const checkpoint: ShadowCheckpoint = {
    published: generated, manifest, state: 'checked', checked: published + 10 * minute,
    evaluated: 0, eligible: 0, accepted: 0, receipts: 0, unresolved: 0, failed: 0, suppressed: 0, reasons: [],
  };
  files.set(checkpointKey(generated), checkpoint);
  return { files, reader, raw, summary, event, checkpoint, routes, inventory,
    audit: (now = start + 67 * minute) => collectAlertCoverage(reader, catalog, start, 1, now) };
}

describe('published generation at handoff', () => {
  it.each([false, true])('rejects old and mixed scoring models even with a matched catalog and clock (batch=%s)', async batched => {
    const { raw, summary, routes } = await fixture(batched);
    const pinned = { ...catalog, models: new Map(catalog.slugs.map(slug =>
      [slug, { zone: slug + '-new', series: new Map([['reviewed', 'cfs']]) }])) };
    for (const row of [...routes, ...summary.rivers]) row.river.conditionZoneId = row.river.slug + '-new';
    for (const row of routes) row.gauge = { sourceId: 'reviewed', unit: 'cfs' } as NonNullable<typeof row.gauge>;
    const read = () => readAlertPublication(raw, pinned, generated);
    await expect(read()).resolves.toHaveProperty('manifest');
    await expect(readAlertPublication(raw, catalog, generated)).rejects.toThrow('Invalid alert detail');
    summary.rivers[0].river.conditionZoneId = 'former';
    await expect(read()).rejects.toThrow('Invalid alert detail');
    routes[0].river.conditionZoneId = 'former';
    await expect(read()).rejects.toThrow('Invalid alert detail');
    routes[0].river.conditionZoneId = summary.rivers[0].river.conditionZoneId = 'a-new';
    routes[0].gauge!.sourceId = 'previous';
    await expect(read()).rejects.toThrow('Invalid alert detail');
    routes[0].gauge!.sourceId = 'reviewed';
    routes[0].gauge!.unit = 'ft';
    await expect(read()).rejects.toThrow('Invalid alert detail');
    routes[0].gauge = null;
    await expect(read()).rejects.toThrow('Invalid alert detail');
    delete routes[0].river.conditionZoneId;
    delete summary.rivers[0].river.conditionZoneId;
    routes[0].gauge = { sourceId: 'reviewed', unit: 'cfs' } as NonNullable<typeof routes[number]['gauge']>;
    await expect(read()).rejects.toThrow('Invalid alert detail');
  });

  it('retains unaffected routes but never joins a different zone to a current summary', async () => {
    const { routes, summary } = await fixture();
    const pinned = { ...catalog, models: new Map(catalog.slugs.map(slug =>
      [slug, { zone: 'current', series: new Map([['reviewed', 'cfs']]) }])) };
    summary.rivers[0].river.conditionZoneId = 'old';
    summary.rivers[1].river.conditionZoneId = 'current';
    const forecast = { generatedAt: stamp, riverCount: 2, withheldCount: 0, rivers: summary.rivers.map(row => ({
      ...structuredClone(row), current: { rating: row.rating, score: row.score },
    })) };
    const storage = { async readJsonWithEtag<T>(name: string) {
      return { value: structuredClone(name === 'today' ? summary : forecast) as T, etag: 'one' };
    } };
    const commit = await readAlertCommit(storage, 'today', pinned);
    const gauge = { sourceId: 'reviewed', unit: 'cfs' } as NonNullable<typeof routes[number]['gauge']>;
    for (const row of routes) { row.gauge = gauge; row.river.conditionZoneId = 'current'; }
    const matches = (i: number) => commit.matches(routes[i].river.slug, { generatedAt: stamp, result: routes[i] });
    expect(matches(0)).toBe(false);
    expect(matches(1)).toBe(true);
    routes[1].river.conditionZoneId = 'old';
    expect(matches(1)).toBe(false);
    routes[1].river.conditionZoneId = 'current';
    gauge.sourceId = 'previous';
    expect(matches(1)).toBe(false);
    const read = () => readAreaAlertBoards(storage, 'today', 'weekend', pinned, true);
    const boards = await read();
    expect(boards.today.map(row => row.river.slug)).toEqual(['b']);
    expect(boards.weekend?.map(row => row.river.slug)).toEqual(['b']);
    forecast.rivers[0].river.conditionZoneId = 'current';
    expect((await read()).weekend).toBeNull();
    expect((await read()).today).toHaveLength(1);
  });

  it('pins both area boards, isolates missing weekend data and rejects mixed generations', async () => {
    const { summary, routes } = await fixture();
    const row = { ...routes[0], current: { rating: routes[0].rating, score: routes[0].score } };
    const forecast = { generatedAt: stamp, riverCount: 1, withheldCount: 1, rivers: [row] };
    let version: string | null = 'w1';
    const storage = {
      async readJsonWithEtag<T>(name: string) {
        return name === 'today' ? { value: structuredClone(summary) as T, etag: 's1' }
          : { value: version ? structuredClone(forecast) as T : null, etag: version };
      },
      async readEtag(name: string) { return name === 'today' ? 's1' : version; },
    };
    const read = () => readAreaAlertBoards(storage, 'today', 'weekend', catalog, true);
    const board = await read();
    expect(board.weekend).toHaveLength(1);
    expect(await board.current(true)).toBe(true);
    version = null;
    expect(await board.current(true)).toBe(false);
    expect(await board.current(false)).toBe(true);
    expect((await read()).weekend).toBeNull();
    version = 'w2';
    forecast.generatedAt = 'other';
    expect((await read()).weekend).toBeNull();
    forecast.generatedAt = stamp;
    row.current.score++;
    expect((await read()).weekend).toBeNull();
    row.current.score--;
    forecast.rivers.push(row);
    forecast.riverCount++;
    forecast.withheldCount--;
    expect((await read()).weekend).toBeNull();
    summary.rivers[0].generatedAt = 'other';
    await expect(read()).rejects.toThrow('Mixed area alert generation');
  });

  it('binds route identity, both timestamps, call fields, catalog and the commit version', async () => {
    const { summary, routes } = await fixture();
    let version: string | null = 'v1';
    const storage = {
      async readJsonWithEtag<T>() { return { value: structuredClone(summary) as T, etag: version }; },
      async readEtag() { return version; },
    };
    const commit = await readAlertCommit(storage, 'summary.json', catalog);
    const snapshot = { generatedAt: stamp, result: routes[0] };
    expect(commit.matches('a', snapshot)).toBe(true);
    expect(commit.matches('b', snapshot)).toBe(false);
    expect(commit.matches('a', { ...snapshot, generatedAt: new Date(generated + 1).toISOString() })).toBe(false);
    expect(commit.matches('a', { ...snapshot, result: { ...routes[0], generatedAt: new Date(generated + 1).toISOString() } })).toBe(false);
    routes[0].readiness.status = 'skip';
    expect(commit.matches('a', snapshot)).toBe(false);
    expect(await commit.current()).toBe(true);
    version = 'v2';
    expect(await commit.current()).toBe(false);
    await expect(readAlertCommit(storage, 'summary.json', { ...catalog, revision: 'old' })).rejects.toThrow();
    summary.rivers.pop();
    await expect(readAlertCommit(storage, 'summary.json', catalog)).rejects.toThrow();
    version = null;
    expect(await commit.current()).toBe(false);
    await expect(readAlertCommit(storage, 'summary.json', catalog)).rejects.toThrow();
  });
});

describe('independent alert coverage observer', () => {
  it('keeps a second commit in the same slot visible when its journal row disappears', async () => {
    const { files, audit, inventory } = await fixture();
    const other = generated + 1;
    files.set(producerKey(slot), { slot, closedAt: slot + 30 * minute, commitCount: 2, commits: [
      inventory.commits[0],
      { generated: other, published: published + 1, summaryHash: '2'.repeat(64) },
    ] });
    const result = await audit();
    expect(result).toMatchObject({ published: 2, captured: 1, checked: 1, timelyPercent: 50 });
    expect(result.issues).toContainEqual({ slot, generated: other, reason: 'capture_missing' });
  });

  it('refuses to report a coverage rate from a journal without independent producer evidence', async () => {
    const { files, audit } = await fixture();
    files.delete(producerKey(slot));
    const result = await audit();
    expect(result.timelyPercent).toBeNull();
    expect(result.published).toBeNull();
    expect(result.issues).toContainEqual({ slot, reason: 'producer_inventory_unknown' });
  });

  it.each([true, false])('accepts a zero-recipient check but withholds marker-only history, batched=%s', async batched => {
    const { audit, files, event } = await fixture(batched);
    files.set('publications.json', [event, { ...event }]);
    const before = structuredClone(files);
    expect(await audit()).toMatchObject({ expected: 2, published: 1, duplicates: 1, verified: 1, checked: 1,
      timely: 1, timelyPercent: 100, historyHours: 0, zeroRecipients: 1, devicePresentations: null,
      issues: [{ slot: slot + 30 * minute, reason: 'producer_stalled' }, { slot: start, reason: 'history_unverified' }] });
    expect(files).toEqual(before);
  });

  it('distinguishes a missing journal, a producer gap and a zero-recipient check', async () => {
    const { audit, files } = await fixture();
    files.clear();
    expect(await audit()).toMatchObject({ published: null, totals: null, catalogHeld: null, timelyPercent: null, historyHours: 0 });
    files.set('publications.json', []);
    for (const time of [slot, slot + 30 * minute]) {
      files.set(producerKey(time), { slot: time, closedAt: time + 30 * minute, commitCount: 0, commits: [] });
    }
    const report = await audit();
    expect(report).toMatchObject({ published: 0, totals: null, timelyPercent: null, zeroRecipients: 0 });
    expect(report.issues.map(i => i.reason)).toEqual(['producer_stalled', 'producer_stalled', 'history_missing']);
  });

  it('does not trust a zero audience shared by the collector and worker when the independent count differs', async () => {
    const { inventory, audit } = await fixture();
    for (const activeRecipients of [1, null, -1]) {
      inventory.commits[0].activeRecipients = activeRecipients;
      const result = await audit();
      expect(result).toMatchObject({ published: 1, zeroRecipients: 0, checked: 0, timelyPercent: 0 });
      expect(result.issues[0].reason).toBe(activeRecipients === 1 ? 'population_mismatch' : 'population_unknown');
    }
  });

  it('retains confirmed commits and a missing capture signal after the whole journal is lost', async () => {
    const { files, audit } = await fixture();
    files.delete('publications.json');
    const result = await audit();
    expect(result).toMatchObject({ published: 1, captured: 0, checked: 0, timelyPercent: 0, totals: null });
    expect(result.issues.map(issue => issue.reason)).toEqual(expect.arrayContaining([
      'publication_journal_missing', 'capture_missing', 'evaluation_unverified',
    ]));
  });

  it('rejects an apparently valid evaluation bound to the wrong producer summary', async () => {
    const { inventory, audit } = await fixture();
    inventory.commits[0].summaryHash = 'a'.repeat(64);
    expect(await audit()).toMatchObject({ published: 1, checked: 0, verified: 0, timelyPercent: 0 });
  });

  it('does not accept truncated, duplicated, late or misattributed producer evidence', async () => {
    for (const patch of [
      { commitCount: 2 }, { slot: slot - 30 * minute }, { closedAt: published - 1 },
      { closedAt: slot + 30 * minute - 1 }, { closedAt: start + 67 * minute + 1 }, { commits: null }, { commits: [{}] },
    ]) {
      const { inventory, audit } = await fixture();
      Object.assign(inventory, patch);
      expect(await audit()).toMatchObject({ published: null, timelyPercent: null, checked: 0 });
    }
    const { inventory, audit } = await fixture();
    inventory.commits.push(inventory.commits[0]);
    inventory.commitCount++;
    expect(await audit()).toMatchObject({ published: null, timelyPercent: null, checked: 0 });
  });

  it('rejects extra journal entries and changes to the producer clock', async () => {
    const { audit, event, files } = await fixture();
    files.set('publications.json', [event, { ...event, generated: generated + 1 }]);
    expect(await audit()).toMatchObject({ published: null, timelyPercent: null });
    files.set('publications.json', [{ ...event, published: published + 1 }]);
    expect(await audit()).toMatchObject({ published: null, timelyPercent: null, checked: 0 });
  });

  it('retains the published denominator if the second detail is missing, stale, or changed after capture', async () => {
    const { audit, routes, files } = await fixture();
    routes[1].explanation = 'changed';
    expect(await audit()).toMatchObject({ verified: 0, published: 1, checked: 0, timelyPercent: 0 });
    routes[1].generatedAt = new Date(slot).toISOString();
    expect((await audit()).issues[0].reason).toBe('unverified_publication');
    files.delete(prefix + 'details/b.json');
    expect((await audit()).checked).toBe(0);
  });

  it('compares with an independent catalog and checks the summary a second time', async () => {
    const { raw, summary } = await fixture();
    await expect(readAlertPublication(raw, { ...catalog, slugs: ['a', 'other'] }, generated)).rejects.toThrow();
    let reads = 0;
    await expect(readAlertPublication({ kind: 'local', readJson: key => {
      if (key === 'summary.json' && ++reads === 2) summary.riverCount = 1;
      return raw.readJson(key);
    } }, catalog, generated)).rejects.toThrow('Summary changed');
    await expect(readAlertPublication({ ...raw, kind: 'blob' }, catalog, generated)).rejects.toThrow('Local snapshots');
  });

  it('rejects a partial bucket export even when the omitted bucket has no subscribers', async () => {
    const { audit, files } = await fixture(true);
    files.delete(prefix + DETAIL_BATCH_FORMAT + '/30.json');
    expect(await audit()).toMatchObject({ published: 1, verified: 0, checked: 0 });
  });

  it('cannot bind two conflicting manifests to the same generation', async () => {
    const { audit, files, event } = await fixture();
    files.set('publications.json', [event, { ...event, manifest: 'other' }]);
    expect(await audit()).toMatchObject({ published: null, timelyPercent: null, checked: 0 });
  });

  it('counts a late producer and timely evaluation on separate clocks', async () => {
    const { audit, event, checkpoint, files, inventory } = await fixture();
    event.published = slot + 11 * minute;
    inventory.commits[0].published = event.published;
    checkpoint.checked = event.published + 10 * minute;
    files.delete(history);
    const report = await audit(inventory.closedAt);
    expect(report).toMatchObject({ timely: 1, historyHours: 0, issues: [{ reason: 'producer_stalled' }] });
    checkpoint.checked++;
    expect((await audit()).issues.map(i => i.reason)).toContain('consumer_stalled');
  });

  it('does not report a successful check when the subscriber population or checkpoint is inconsistent', async () => {
    const { audit, checkpoint, event, inventory } = await fixture();
    inventory.commits[0].activeRecipients = 1;
    event.recipients = 1;
    expect((await audit()).checked).toBe(0);
    checkpoint.evaluated = 1;
    checkpoint.accepted = 1;
    expect((await audit()).checked).toBe(0);
    checkpoint.eligible = 1;
    checkpoint.receipts = 1;
    checkpoint.manifest = 'other';
    expect((await audit()).checked).toBe(0);
    checkpoint.manifest = event.manifest;
    checkpoint.checked = generated;
    expect((await audit()).checked).toBe(0);
    checkpoint.checked = published + 70 * minute;
    expect((await audit()).checked).toBe(0);
  });

  it('ignores future publications and distinguishes unconfirmed history from a completed hour', async () => {
    const { audit, files, event } = await fixture();
    files.set(history, { generated: generated + minute, recordedAt: published });
    expect((await audit()).issues.map(i => i.reason)).toContain('history_mismatch');
    event.published = start + 61 * minute;
    expect(await audit()).toMatchObject({ checked: 0, published: null, timelyPercent: null });
  });

  it('does not emit arbitrary stored messages, endpoints or tokens in its report', async () => {
    const { audit, checkpoint } = await fixture();
    checkpoint.reasons.push('https://fixture.invalid/?token=secret');
    const report = await audit();
    expect(report.issues[0].reason).toBe('unclassified_failure');
    expect(JSON.stringify(report)).not.toContain('secret');
  });
});
