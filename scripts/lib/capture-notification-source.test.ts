import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { audienceProof } from '../../src/lib/alert-audience';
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

async function setup() {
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
  async function prepare(role: 'collector' | 'witness') {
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
    await write('alerts.json', { alerts: [alert] });
    await write('events.json', { events: [] });
    await write('area-notifications/subscriptions.json', { subscriptions: [member] });
    const command = (args: string[]) => {
      const result = spawnSync(process.execPath, ['--import', 'tsx', ...args], { encoding: 'utf8', windowsHide: true });
      const logs = result.stdout + result.stderr;
      check(logs);
      expect(logs).not.toContain(alert.id);
      expect(logs).not.toContain(member.id);
      return result.status;
    };
    const run = () => command(['scripts/capture-notification-source.ts', role, source, target, String(slot),
      String(generated), keyFile, signingFile]);
    const refresh = () => command(['scripts/refresh-area-audience.ts', source, join(target, 'area.json'), String(generated), keyFile]);
    return { publicKey, run, refresh, write, acquisition };
  }
  return { prepare, target, read, key };
}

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
