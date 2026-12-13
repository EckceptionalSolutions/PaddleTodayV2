import { randomBytes } from 'node:crypto';
import { audiencePath, audienceProof } from '../src/lib/alert-audience';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectAlertCoverage } from '../src/lib/alert-coverage';
import { observeAlertCommit, recordPublicationHour } from '../src/lib/alert-generation-owner';
import { closeProducerSlot, producerCommit } from '../src/lib/alert-producer-inventory';
import { createJsonStorage } from '../src/lib/blob-storage';

const start = Date.parse('2026-12-05T00:00:00Z');
const minute = 60_000;
const hour = 60 * minute;
const catalog = { revision: 'synthetic', slugs: ['sample'] };

async function simulate(dir: string) {
  const open = (folder: string) => createJsonStorage({
    localDirectory: join(dir, folder), validate: () => true, label: 'synthetic', space: 0,
  });
  const storage = open('evidence');
  const audienceKey = randomBytes(32);
  const latest = open('latest');
  const handoffs = new Set<string>();
  let now = start;
  const clock = () => now;
  let recovered = false;
  for (let i = 0; i < 336; i++) {
    const slot = start + (7 + i * 30) * minute;
    if (i === 47 || i === 77) {
      now = slot + 30 * minute;
      await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 0, commits: [] });
    } else {
      const generated = slot + minute;
      const published = generated + 15_000;
      const generatedAt = new Date(generated).toISOString();
      const low = i % 48 < 6;
      const blocked = i % 48 === 6;
      const result = {
        generatedAt, river: { slug: 'sample' }, rating: low ? 'Fair' : 'Good', score: low ? 55 : 88,
        readiness: { status: blocked ? 'skip' : 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' },
        scoreBreakdown: { riverQuality: low ? 52 : 85, windAdjustment: 2, temperatureAdjustment: 1,
          rainAdjustment: 0, comfortAdjustment: 0 },
        gaugeBandLabel: low ? 'Low' : 'In range', gauge: { current: low ? 5 : 7.1, unit: 'ft' }, weather: null,
      };
      const summary = { generatedAt, riverCount: 1, rivers: [result], catalog: { revision: catalog.revision, scoredRoutes: 1 } };
      const source = open(String(generated));
      await source.writeJson('details/sample.json', { generatedAt, result });
      await source.writeJson('summary.json', summary);
      await latest.writeJson('summary.json', summary);
      const subscribers = i === 23 ? [] : ['a', 'b'].map(letter => ({
        id: letter.repeat(32), riverSlug: 'sample', threshold: 'good' as const, isActive: true,
        attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
        updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
        lastState: 'below_threshold' as const, lastTriggeredAt: null,
      }));
      await storage.writeJson(audiencePath(generated), audienceProof(generated, subscribers, audienceKey));
      const commit = producerCommit(summary, published, subscribers.length);
      now = published + (i === 81 ? 11 : 2) * minute;
      if (i === 94) await latest.writeJson('summary.json', { generatedAt: new Date(now).toISOString() });
      const event = {
        source, latest, catalog, slot, commit, subscribers, clock, audienceKey,
        async stillActive(id: string) {
          assert.ok(!blocked && !low);
          const key = generated + '/' + id;
          assert.ok(!handoffs.has(key));
          handoffs.add(key);
          return !(i === 7 && id.startsWith('a'));
        },
      };
      const [first, replay] = await Promise.all([
        observeAlertCommit({ ...event, storage }), observeAlertCommit({ ...event, storage: open('evidence') }),
      ]);
      assert.deepEqual(first, replay);
      if (i === 94) assert.equal(first.state, 'superseded');
      now = slot + 30 * minute;
      await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [commit] });
    }
    // Retain the first publication at :37 while the second slot opens.
    if (i % 2 === 0) {
      const bucket = Math.floor(slot / hour);
      if (i === 12) {
        const interrupted: typeof storage = { ...storage, writeJson: async (name, value, options) => {
          if (name === 'history/' + bucket + '.json') throw new Error('interrupted');
          return storage.writeJson(name, value, options);
        } };
        await assert.rejects(recordPublicationHour(interrupted, catalog, bucket, clock), /interrupted/);
        assert.equal(await storage.readJson('history/' + bucket + '.json'), null);
        recovered = true;
      }
      await recordPublicationHour(open('evidence'), catalog, bucket, clock);
    }
  }
  const { rows, ...report } = await collectAlertCoverage(storage, catalog, start, 168, start + 168 * hour + 7 * minute, audienceKey);
  assert.equal(report.published, 334);
  assert.equal(report.checked, 333);
  assert.equal(report.timely, 332);
  assert.equal(report.historyHours, 168);
  assert.equal(report.zeroRecipients, 1);
  assert.equal(report.wouldSend, 14);
  assert.equal(report.totals?.suppressed, 1);
  assert.equal(report.totals?.accepted, 0);
  assert.equal(report.totals?.receipts, 0);
  assert.equal(handoffs.size, 15);
  assert.equal(rows.length, report.published);
  assert.ok(recovered);
  // Swap one active registration for another in two independent fixture exports.
  // The headcount stays at two. Both generations remain in the denominator.
  for (const { generated } of rows.slice(0, 2)) {
    const changed = ['a', 'c'].map(letter => ({
      id: letter.repeat(32), riverSlug: 'sample', threshold: 'good' as const, isActive: true,
      attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
      updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
      lastState: 'below_threshold' as const, lastTriggeredAt: null,
    }));
    await storage.writeJson(audiencePath(generated), audienceProof(generated, changed, audienceKey));
  }
  const drift = await collectAlertCoverage(storage, catalog, start, 168, start + 168 * hour + 7 * minute, audienceKey);
  assert.equal(drift.published, report.published);
  assert.equal(drift.verified, report.verified);
  assert.equal(drift.historyHours, report.historyHours);
  assert.equal(drift.checked, report.checked - 2);
  assert.equal(drift.timely, report.timely - 2);
  assert.equal(drift.issues.filter(issue => issue.reason === 'audience_unverified').length, 2);
  assert.ok(report.timelyPercent! >= 99 && drift.timelyPercent! < 99);
  const changedAudience = { published: drift.published, checked: drift.checked, timely: drift.timely,
    timelyPercent: drift.timelyPercent, historyHours: drift.historyHours };
  console.log(JSON.stringify({ mode: 'synthetic-local', recovered, changedAudience, ...report }, null, 2));
}

const dir = await mkdtemp(join(tmpdir(), 'paddle-alert-fixture-'));
try {
  await simulate(dir);
} finally {
  await rm(dir, { recursive: true, force: true });
}
