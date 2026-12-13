import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { audienceProof, thresholdRefresh } from '../../src/lib/alert-audience';
import { riverAlertDeliveryKey } from '../../src/lib/alert-delivery';

it('validates private threshold refreshes and exports without leaking contacts or replacing files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pt-threshold-'));
  try {
    const generated = Date.parse('2026-12-10T15:07:00Z');
    const generatedAt = new Date(generated).toISOString();
    const alert = { id: 'a'.repeat(32), type: 'river_threshold', isActive: true, registration: 'fixture',
      email: 'secret@example.invalid', expoPushToken: 'test-device', deliveryMethod: 'push', riverId: null,
      riverSlug: 'sample', riverName: 'Test', riverReach: 'Reach', threshold: 'good' as const, lastState: 'below_threshold',
      lastEvaluatedAt: null, lastTriggeredAt: null, createdAt: generatedAt, updatedAt: generatedAt };
    const deliveryKey = riverAlertDeliveryKey(alert, { generatedAt });
    const event = { id: 'event', alertId: alert.id, riverId: null, riverSlug: 'sample', triggeredScore: 85,
      triggeredLabel: 'Good', threshold: alert.threshold, message: 'private-message', sentAt: generatedAt,
      deliveryKey, deliveryId: 'test-ticket', deliveryStatus: 'failed' };
    const snapshot = join(dir, 'copy'), independent = join(dir, 'independent');
    const key = randomBytes(32), keyFile = join(dir, 'key');
    const roster = join(dir, 'roster.json'), proof = join(dir, 'proof.json');
    await writeFile(keyFile, key);
    const run = (...args: string[]) => {
      const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/export-threshold-audience.ts', ...args],
        { encoding: 'utf8', windowsHide: true });
      const logs = result.stdout + result.stderr;
      for (const privateValue of [dir, deliveryKey, alert.id, alert.email, alert.expoPushToken, event.message,
        event.deliveryId, 'private-version', 'changed-device', key.toString('hex'), key.toString('base64')]) {
        expect(logs.includes(privateValue)).toBe(false);
      }
      return result.status;
    };
    for (const path of [snapshot, independent]) {
      await mkdir(path);
      await writeFile(join(path, 'alerts.json'), JSON.stringify({ alerts: [alert] }));
    }
    expect(run('--roster', snapshot, String(generated), roster)).toBe(2);
    for (const path of [snapshot, independent]) {
      await writeFile(join(path, 'events.json'), JSON.stringify({ events: [event] }));
    }
    expect(run('--roster', snapshot, String(generated), roster)).toBe(0);
    expect(run('--proof', independent, String(generated), proof, keyFile)).toBe(0);
    const raw = await readFile(roster, 'utf8');
    for (const privateValue of [deliveryKey, alert.email, alert.expoPushToken, event.message, event.deliveryId]) {
      expect(raw.includes(privateValue)).toBe(false);
    }
    expect(JSON.parse(raw)[0].generationSentAt).toBe(generatedAt);
    expect(JSON.parse(await readFile(proof, 'utf8'))).toEqual(audienceProof(generated, JSON.parse(raw), key));
    const stage = join(dir, 'stage');
    await mkdir(stage);
    const output = join(stage, 'threshold.json');
    const refresh = (path = output, audit = keyFile) => run('--refresh', snapshot, String(generated), path, audit);
    const write = (name: string, data: unknown) => writeFile(join(snapshot, name), JSON.stringify(data));
    const revisions = { alerts: 'private-version', events: 'v2' };
    const meta = { generated, startedAt: generated + 20, finishedAt: generated + 30, before: revisions, after: revisions };
    expect(refresh()).toBe(2); // No acquisition evidence.
    for (const invalid of [
      { generated: generated + 1 }, { startedAt: generated - 1 }, { startedAt: meta.finishedAt + 1 },
      { finishedAt: meta.startedAt + 60_001 }, { startedAt: Date.now() + 60_000, finishedAt: Date.now() + 60_001 },
      { after: { ...revisions, events: 'new' } }, { after: { ...revisions, alerts: 'new' } },
      { before: { ...revisions, alerts: ' ' }, after: { ...revisions, alerts: ' ' } },
    ]) {
      await write('refresh.json', { ...meta, ...invalid });
      expect(refresh()).toBe(2);
    }
    await write('refresh.json', meta);
    expect(run('--refresh', snapshot, String(generated), output)).toBe(2);
    expect(refresh(join(snapshot, 'inside.json'))).toBe(2);
    for (const root of [snapshot, stage]) {
      const nested = join(root, 'audit-key');
      await writeFile(nested, key);
      expect(refresh(output, nested)).toBe(2);
    }
    const future = new Date(meta.finishedAt + 1).toISOString();
    for (const patch of [{ sentAt: future }, { deliveryUpdatedAt: future }]) {
      await write('events.json', { events: [{ ...event, ...patch }] });
      expect(refresh()).toBe(2);
    }
    await write('events.json', { events: [event] });
    for (const patch of [{ updatedAt: future }, { lastTriggeredAt: future }, { expoPushToken: null },
      { expoPushToken: '  ' }, { expoPushToken: 3 }, { deliveryMethod: 'email', email: '' }]) {
      await write('alerts.json', { alerts: [{ ...alert, ...patch }] });
      expect(refresh()).toBe(2);
    }
    await write('alerts.json', { alerts: [alert] });
    expect(refresh()).toBe(0);
    const signed = await readFile(output, 'utf8');
    for (const value of [deliveryKey, alert.email, alert.expoPushToken, event.message, event.deliveryId, 'private-version']) {
      expect(signed.includes(value)).toBe(false);
    }
    const { members } = JSON.parse(signed);
    expect(members[0].id === alert.id).toBe(true);
    expect(members[0].generationSentAt).toBe(generatedAt);
    const expected = thresholdRefresh({ generated, startedAt: meta.startedAt, observedAt: meta.finishedAt, members }, key);
    expect(typeof expected.seal).toBe('string');
    expect(JSON.parse(signed).seal === expected.seal).toBe(true);
    await write('alerts.json', { alerts: [{ ...alert, expoPushToken: 'changed-device' }] });
    expect(refresh()).toBe(2);
    expect(await readFile(output, 'utf8') === signed).toBe(true);
    const changed = join(stage, 'changed.json');
    expect(refresh(changed)).toBe(0);
    const next = await readFile(changed, 'utf8');
    expect(next.includes('changed-device')).toBe(false);
    expect(JSON.parse(next).seal).not.toBe(expected.seal);

    await writeFile(join(snapshot, 'events.json'), '{"events":[]}');
    expect(run('--roster', snapshot, String(generated), roster)).toBe(2);
    expect(await readFile(roster, 'utf8') === raw).toBe(true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 60_000);
