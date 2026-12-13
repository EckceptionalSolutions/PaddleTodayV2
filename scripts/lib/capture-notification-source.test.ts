import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';
import { audienceProof } from '../../src/lib/alert-audience';
import { createRiverThresholdAlert } from '../../src/lib/alerts';
import { observeNotificationGeneration } from '../../src/lib/alert-open-observer';
import { producerCommit, producerKey, type ProducerCommit } from '../../src/lib/alert-producer-inventory';
import { createJsonStorage } from '../../src/lib/blob-storage';
import { areaProof } from '../../src/lib/area-shadow';
import { verifyCapture, type Acquisition } from '../../src/lib/notification-capture';

const slot = Date.parse('2025-12-10T15:07:00Z'), generated = slot + 100;
const stamp = new Date(generated).toISOString(), file = generated + '.json';
const commit = { generated, writeStarted: generated + 10, published: generated + 20,
  summaryHash: 'd'.repeat(64), detailManifest: 'e'.repeat(64), activeRecipients: 1 };
const alert = { id: 'a'.repeat(32), type: 'river_threshold', isActive: true, registration: 'fixture',
  email: 'private@example.invalid', expoPushToken: 'private-device', deliveryMethod: 'push', riverId: null,
  riverSlug: 'sample', riverName: 'Test', riverReach: 'Reach', threshold: 'good', lastState: 'below_threshold',
  lastEvaluatedAt: null, lastTriggeredAt: null, createdAt: stamp, updatedAt: stamp };
const member = { id: 'b'.repeat(32), registration: 'revision', isActive: true, expoPushToken: alert.expoPushToken,
  managementToken: 'private-control', locationLabel: 'private-label', latitude: 44, longitude: -93,
  timeZone: 'America/Chicago', maxTravelMinutes: 90, todayEnabled: true, weekendEnabled: true,
  lastTodaySentAt: null, lastWeekendSentAt: null, lastWeekendKey: null, lastTodayEligibleSlugs: [],
  createdAt: stamp, updatedAt: stamp };

async function setup(publication: { slot: number; commit: ProducerCommit & { writeStarted: number } } = { slot, commit }) {
  const dir = await mkdtemp(join(tmpdir(), 'pt-capture-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, 'target'), key = randomBytes(32), keyFile = join(dir, 'audit-key');
  await mkdir(target);
  await writeFile(keyFile, key);
  const secrets = [dir, alert.email, alert.expoPushToken, member.managementToken, member.locationLabel,
    'private-version', 'PRIVATE KEY', key.toString('hex'), key.toString('base64')];
  const check = (text: string) => {
    for (const secret of secrets) expect(text.includes(secret)).toBe(false);
  };
  const read = async (path: string) => {
    const data = await readFile(join(target, path), 'utf8');
    check(data);
    return JSON.parse(data);
  };
  async function prepare(role: 'collector' | 'witness', roster: { alerts: { id: string }[] } = { alerts: [alert] }) {
    const { slot, commit } = publication;
    const { generated } = commit;
    const source = join(dir, role), signingFile = join(dir, role + '.pem');
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const captureId = randomBytes(16).toString('hex');
    secrets.push(captureId, pem.split('\n')[1]);
    await writeFile(signingFile, pem);
    await mkdir(join(source, 'producer'), { recursive: true });
    await mkdir(join(source, 'area-notifications'));
    const versions = { alerts: 'private-version', events: 'v2', subscriptions: 'v3', configuration: 'v4', weekend: 'disabled' };
    const acquisition: Acquisition = { slot, generated, captureId, areaEnabled: false, startedAt: commit.writeStarted,
      finishedAt: commit.published, before: versions, after: { ...versions } };
    const write = (path: string, value: unknown) => writeFile(join(source, path), JSON.stringify(value));
    await write('acquisition.json', acquisition);
    await write('producer/' + slot + '.json', { slot, pending: [], commits: [commit] });
    await write('alerts.json', roster);
    await write('events.json', { events: [] });
    await write('area-notifications/subscriptions.json', { subscriptions: [member] });
    const command = (args: string[]) => {
      const result = spawnSync(process.execPath, ['--import', 'tsx', ...args], { encoding: 'utf8', windowsHide: true });
      const logs = result.stdout + result.stderr;
      check(logs);
      for (const row of roster.alerts) expect(logs.includes(row.id)).toBe(false);
      expect(logs.includes(member.id)).toBe(false);
      return result.status;
    };
    const run = () => command(['scripts/capture-notification-source.ts', role, source, target, String(slot),
      String(generated), keyFile, signingFile]);
    const refresh = () => command(['scripts/refresh-area-audience.ts', source, join(target, 'area.json'), String(generated), keyFile]);
    async function refreshThreshold(output: string) {
      // Acquire a new private pair after both receipts exist. Do not reuse the
      // immutable publication directory or change either host's capture.
      const copy = join(dir, 'threshold-recheck');
      await mkdir(copy);
      const startedAt = Date.now();
      await writeFile(join(copy, 'alerts.json'), JSON.stringify(roster));
      await writeFile(join(copy, 'events.json'), '{"events":[]}');
      const revision = { alerts: 'private-version', events: 'v2' };
      await writeFile(join(copy, 'refresh.json'), JSON.stringify({
        generated, startedAt, finishedAt: Date.now(), before: revision, after: revision,
      }));
      return command(['scripts/export-threshold-audience.ts', '--refresh', copy, String(generated), output, keyFile]);
    }
    return { publicKey, run, refresh, refreshThreshold, write, acquisition };
  }
  return { prepare, target, read, key, dir };
}

it('observes an app-created threshold subscription through both signed captures and the refreshed roster', async () => {
  // The capture commands sign with the real clock. Use a recent synthetic publication.
  const generated = Date.now() - 60_000;
  const slot = Math.floor((generated - 420_000) / 1_800_000) * 1_800_000 + 420_000;
  const generatedAt = new Date(generated).toISOString();
  const catalog = { revision: 'fixture', slugs: ['sample'] };
  const row = { generatedAt, river: { slug: 'sample' }, rating: 'Good', score: 88,
    readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' } };
  const summary = { generatedAt, catalog: { revision: catalog.revision, scoredRoutes: 1 }, rivers: [row], riverCount: 1 };
  const commit = { ...producerCommit(summary, generated + 20, 1), writeStarted: generated + 10 };
  const { dir, prepare, target, key, read } = await setup({ slot, commit });
  vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', '');
  vi.stubEnv('RIVER_ALERTS_REQUIRE_ROSTER', 'false');
  vi.stubEnv('RIVER_ALERTS_DIR', dir);
  vi.stubEnv('RIVER_ALERTS_BLOB_PREFIX', 'fixture');
  onTestFinished(() => { vi.unstubAllEnvs(); });
  const { alert: created } = await createRiverThresholdAlert({ deliveryMethod: 'push', expoPushToken: alert.expoPushToken,
    riverSlug: 'sample', riverName: 'Test', riverReach: 'Reach', threshold: 'good', initialState: 'below_threshold',
    now: generatedAt });
  const roster = JSON.parse(await readFile(join(dir, 'fixture/alerts.json'), 'utf8'));
  const collector = await prepare('collector', roster), witness = await prepare('witness', roster);
  expect(collector.run()).toBe(0);
  expect(witness.run()).toBe(0);
  const local = (path: string) => createJsonStorage({ localDirectory: join(target, path), label: 'fixture', validate: () => true });
  const producer = local('source'), latest = local('source/latest'), storage = local('evidence');
  await producer.writeJson(producerKey(slot), { slot, pending: [], commits: [commit] });
  await producer.writeJson('raw/' + generated + '/summary.json', summary);
  await producer.writeJson('raw/' + generated + '/details/sample.json', { generatedAt, result: row });
  await latest.writeJson('summary.json', summary);
  expect(await collector.refreshThreshold(join(target, 'source/latest/threshold.json'))).toBe(0);
  const initial = await read('source/rosters/threshold/' + generated + '.json');
  expect(initial[0].id === created.id).toBe(true);
  const current = await read('source/latest/threshold.json');
  expect(current.members[0].id === created.id).toBe(true);
  expect(current.generated).toBe(generated);
  for (const role of ['collector', 'witness']) {
    const receipt = await read('evidence/captures/' + role + '/' + generated + '.json');
    expect(current.startedAt).toBeGreaterThanOrEqual(receipt.signedAt);
  }
  const observe = () => observeNotificationGeneration({ producer, latest, storage, generated, slot, catalog, key,
    clock: Date.now, pins: { collector: collector.publicKey, witness: witness.publicKey } });
  // A raw array or a changed envelope must fail before claiming the crossing.
  for (const invalid of [current.members, { ...current, members: [] },
    { ...current, members: [{ ...current.members[0], id: '../unsafe' }] }]) {
    await latest.writeJson('threshold.json', invalid);
    expect((await observe()).threshold.status).toBe('unverified');
  }
  await latest.writeJson('threshold.json', current);
  const result = await observe();
  expect(result).toMatchObject({ timely: true, threshold: { evaluated: 1, wouldSend: 1 } });
  expect(JSON.stringify(result).includes(created.id)).toBe(false);
  await rm(join(target, 'source/latest/threshold.json'));
  expect((await observe()).threshold).toEqual(result.threshold);
}, 60_000);

it('stages one stable private refresh and refuses mixed inputs, future history or overwrite', async () => {
  const { prepare, read, target } = await setup();
  const { write, refresh, acquisition } = await prepare('collector');
  const metadata = { ...acquisition, areaEnabled: true };
  await write('refresh.json', { ...metadata, after: { ...metadata.after, configuration: 'changed' } });
  expect(refresh()).toBe(2);
  await write('refresh.json', metadata);
  await write('area-notifications/subscriptions.json', { subscriptions: [{ ...member, updatedAt: new Date(generated + 30).toISOString() }] });
  expect(refresh()).toBe(2);
  expect(await readdir(target)).toEqual([]);
  await write('area-notifications/subscriptions.json', { subscriptions: [member] });
  expect(refresh()).toBe(0);
  const row = await read('area.json');
  expect(row).toMatchObject({ generated, enabled: true, observedAt: acquisition.finishedAt,
    members: [{ id: member.id, bindings: { today: expect.any(String), weekend: expect.any(String) } }] });
  expect(refresh()).toBe(2);
  expect(await read('area.json')).toEqual(row);
}, 60_000);

it('verifies two independent captures and keeps private inputs out of logs, rosters and evidence', async () => {
  const { prepare, read, target, key } = await setup();
  const collector = await prepare('collector'), witness = await prepare('witness');
  expect(collector.run()).toBe(0);
  expect(witness.run()).toBe(0);
  const threshold = await read('source/rosters/threshold/' + file);
  const area = await read('source/rosters/area/' + file);
  expect(threshold).toMatchObject([{ id: alert.id }]);
  expect(area).toMatchObject([{ id: member.id, hasDestination: true }]);
  const audience = audienceProof(generated, threshold, key);
  const proof = areaProof(commit, false, area, null, key);
  expect(await read('evidence/audience/' + file)).toEqual(audience);
  expect(await read('evidence/area/source/' + file)).toEqual(proof);
  const reader = { kind: 'local' as const, readJson: (path: string) => read('evidence/' + path) };
  const pins = { collector: collector.publicKey, witness: witness.publicKey };
  await expect(verifyCapture(reader, slot, commit, proof.seal, pins, Date.now()))
    .resolves.toMatchObject({ audienceMac: audience.audienceMac, areaSeal: proof.seal });

  const snapshot = async () => {
    const files = await readdir(target, { recursive: true, withFileTypes: true });
    const paths = files.filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).sort();
    return Promise.all(paths.map(async path => [path, await readFile(path, 'utf8')]));
  };
  const before = await snapshot();
  expect(before).toHaveLength(6);
  expect(collector.run()).toBe(2);
  expect(witness.run()).toBe(2);
  expect(await snapshot()).toEqual(before);
}, 60_000);

it('rejects changing source versions before publishing any evidence and redacts malformed input', async () => {
  const { prepare, target } = await setup();
  const { run, write, acquisition } = await prepare('witness');
  await write('acquisition.json', { ...acquisition, after: { ...acquisition.after, events: 'changed' } });
  expect(run()).toBe(2);
  await write('acquisition.json', acquisition);
  await write('events.json', { events: alert.email });
  expect(run()).toBe(2);
  const files = await readdir(target, { recursive: true, withFileTypes: true });
  expect(files.some(f => f.isFile())).toBe(false);
}, 60_000);

it('binds enabled area evidence to the same generation of the weekend forecast', async () => {
  const { prepare, read } = await setup();
  const { run, write, acquisition } = await prepare('witness');
  const versions = { ...acquisition.before, weekend: 'private-version' };
  await write('acquisition.json', { ...acquisition, areaEnabled: true, before: versions, after: versions });
  await write('weekend-summary.json', { generatedAt: new Date(slot).toISOString() });
  expect(run()).toBe(2);
  const weekend = { generatedAt: stamp };
  await write('weekend-summary.json', weekend);
  expect(run()).toBe(0);
  expect(await read('evidence/area/source/' + file)).toMatchObject({
    enabled: true, recipients: 1, weekendHash: createHash('sha256').update(JSON.stringify(weekend)).digest('hex'),
  });
}, 60_000);

it('withholds both signatures and the refresh for conflicting active device registrations', async () => {
  const { prepare, target } = await setup();
  for (const role of ['collector', 'witness'] as const) {
    const { write, run, refresh, acquisition } = await prepare(role);
    await write('area-notifications/subscriptions.json', {
      subscriptions: [member, { ...member, id: 'c'.repeat(32), registration: 'other' }],
    });
    expect(run()).toBe(2);
    if (role === 'collector') {
      await write('refresh.json', { ...acquisition, areaEnabled: true });
      expect(refresh()).toBe(2);
    }
    expect(await readdir(target)).toEqual([]);
  }
}, 60_000);
