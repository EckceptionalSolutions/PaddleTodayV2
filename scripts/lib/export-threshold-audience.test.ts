import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { audienceProof } from '../../src/lib/alert-audience';
import { riverAlertDeliveryKey } from '../../src/lib/alert-delivery';

it('exports private threshold evidence without leaking contacts or replacing earlier files', async () => {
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
      for (const privateValue of [dir, deliveryKey, alert.id, alert.email, alert.expoPushToken, key.toString('hex')]) {
        expect(logs).not.toContain(privateValue);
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
      expect(raw).not.toContain(privateValue);
    }
    expect(JSON.parse(raw)[0].generationSentAt).toBe(generatedAt);
    expect(JSON.parse(await readFile(proof, 'utf8'))).toEqual(audienceProof(generated, JSON.parse(raw), key));
    await writeFile(join(snapshot, 'events.json'), '{"events":[]}');
    expect(run('--roster', snapshot, String(generated), roster)).toBe(2);
    expect(await readFile(roster, 'utf8')).toBe(raw);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 60_000);
