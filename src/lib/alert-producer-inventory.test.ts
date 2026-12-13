import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { captureAlertPublication, closeProducerSlot, producerCommit, producerKey } from './alert-producer-inventory';
import { collectAlertCoverage } from './alert-coverage';
import { createJsonStorage, type JsonStorage } from './blob-storage';
import { shadowGeneration } from './alert-shadow';

const start = Date.parse('2026-12-10T15:00:00Z');
const minute = 60_000;
const slot = start + 7 * minute;
const generated = slot + 720;
const published = generated + 830;
const generatedAt = new Date(generated).toISOString();
const catalog = { revision: 'offline', slugs: ['river'] };
const row = { generatedAt, river: { slug: 'river' }, score: 86, rating: 'Good',
  readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' } };
const summary = { generatedAt, catalog: { revision: catalog.revision, scoredRoutes: 1 }, riverCount: 1, rivers: [row] };
const closure = { slot, closedAt: slot + 30 * minute, commitCount: 1, commits: [producerCommit(summary, published, 0)] };
const event = { slot, generated, published, recipients: 0 };
const prefix = 'archive/' + generated + '/';
let dir: string;
let source: JsonStorage, output: JsonStorage;
const open = (name: string) => createJsonStorage({
  localDirectory: join(dir, name), label: 'fixture', validate: () => true,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pt-inventory-'));
  source = open('producer');
  output = open('observer');
  await source.writeJson('summary.json', summary);
  await source.writeJson('details/river.json', { generatedAt, result: row });
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('independent publication export', () => {
  it.each([closure, { ...closure, commitCount: 0, commits: [] }])(
    'waits for the entire admission interval with $commitCount scheduled writes', async record => {
      await expect(closeProducerSlot(output, { ...record, closedAt: closure.closedAt - 1 })).rejects.toThrow('Invalid producer inventory');
      expect(await output.readJson(producerKey(slot))).toBeNull();
      await closeProducerSlot(output, record);
      expect(await output.readJson(producerKey(slot))).toEqual(record);
    });

  it('protects closed slots and archives against replacement or altered generations', async () => {
    await expect(captureAlertPublication(output, source, catalog, event)).rejects.toThrow('Missing producer');
    await closeProducerSlot(output, closure);
    await closeProducerSlot(output, closure);
    await expect(closeProducerSlot(output, { ...closure, commitCount: 0, commits: [] })).rejects.toThrow('Conflicting');
    await expect(captureAlertPublication(output, source, catalog, { ...event, published: published + 1 }))
      .rejects.toThrow('Unconfirmed');
    await source.writeJson('summary.json', { ...summary, changed: true });
    await expect(captureAlertPublication(output, source, catalog, event)).rejects.toThrow('Mismatched');
    expect(await output.listJsonNames()).toEqual([producerKey(slot)]);
    await source.writeJson('summary.json', summary);
    await captureAlertPublication(output, source, catalog, event);
    await source.writeJson('details/river.json', { generatedAt, result: { ...row, note: 'different' } });
    await expect(captureAlertPublication(output, source, catalog, event)).rejects.toThrow('Conflicting');
    expect(await output.readJson(prefix + 'details/river.json')).toEqual({ generatedAt, result: row });
  });

  it('recovers a crash before journal append and keeps one zero-recipient checkpoint through replay', async () => {
    await closeProducerSlot(output, closure);
    const interrupted: JsonStorage = {
      ...output,
      async writeJson(key, value, options) {
        if (key === 'publications.json') throw new Error('interrupted');
        return output.writeJson(key, value, options);
      },
    };
    await expect(captureAlertPublication(interrupted, source, catalog, event)).rejects.toThrow('interrupted');
    const audit = () => collectAlertCoverage(open('observer'), catalog, start, 1, closure.closedAt);
    expect(await audit()).toMatchObject({ published: 1, captured: 0, timelyPercent: 0 });
    const storage = open('observer');
    const [publication] = await Promise.all([0, 1].map(() => captureAlertPublication(storage, source, catalog, event)));
    await expect(captureAlertPublication(storage, source, catalog, { ...event, recipients: 1 })).rejects.toThrow('Conflicting');
    expect(await output.readJson('publications.json')).toHaveLength(1);
    const checkpoint = await shadowGeneration({
      storage, ...publication, published: generated, subscribers: [], audienceKey: new Uint8Array(32).fill(42), now: published + minute,
      stillActive: async () => { throw new Error('unexpected subscriber'); },
      outcome: () => { throw new Error('unexpected handoff'); },
    });
    expect(checkpoint.evaluated).toBe(0);
    expect(await audit()).toMatchObject({ published: 1, captured: 1, verified: 1, checked: 1,
      zeroRecipients: 1, timelyPercent: 100, issues: [] });
  });

  it('rejects nonlocal storage, invalid slots, incomplete details and unknown populations', async () => {
    const cloud = { ...output, kind: 'blob' as const };
    await expect(closeProducerSlot(cloud, closure)).rejects.toThrow();
    await expect(closeProducerSlot(output, { ...closure, slot: slot + 1 })).rejects.toThrow();
    await expect(closeProducerSlot(output, { ...closure, commitCount: 2 })).rejects.toThrow();
    await expect(captureAlertPublication(output, cloud, catalog, event)).rejects.toThrow();
    await expect(captureAlertPublication(cloud, source, catalog, event)).rejects.toThrow();
    await closeProducerSlot(output, closure);
    await expect(captureAlertPublication(output, source, catalog, { ...event, recipients: -1 })).rejects.toThrow();
    await source.deleteJson('details/river.json');
    await expect(captureAlertPublication(output, source, catalog, event)).rejects.toThrow('Missing alert detail');
    expect(await output.listJsonNames()).toEqual([producerKey(slot)]);
  });
});
