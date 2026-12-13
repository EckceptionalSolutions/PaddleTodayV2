// Offline projection of ONE acquisition. Never pass both signing keys to this tool.
import { createPrivateKey } from 'node:crypto';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isAlertsStore, isAlertEventsStore } from '../src/lib/alerts';
import { audiencePath, audienceProof, exportThresholdRoster, isThresholdEvidenceId } from '../src/lib/alert-audience';
import { producerKey } from '../src/lib/alert-producer-inventory';
import { exportAreaRoster } from '../src/lib/area-export';
import { isSubscriptionStore } from '../src/lib/area-notifications';
import { areaProof, areaProofKey } from '../src/lib/area-shadow';
import { capturePath, signCapture, type Acquisition } from '../src/lib/notification-capture';
import { confirmedOpenCommit } from '../src/lib/snapshot-publication';
import { contains } from './lib/notification-files';

async function main() {
  const [role, input, target, slotMs, genMs, auditFile, signingFile, ...extra] = process.argv.slice(2);
  const slot = Number(slotMs), generated = Number(genMs);
  if ((role !== 'collector' && role !== 'witness') || !input || !target || !auditFile || !signingFile || extra.length ||
      !/^\d+$/.test(slotMs) || !/^\d+$/.test(genMs) || !Number.isSafeInteger(slot) || slot % 1_800_000 !== 420_000 ||
      !Number.isSafeInteger(generated) || generated < slot) throw Error('Arguments');
  const [source, output, audit, signing] = await Promise.all([input, target, auditFile, signingFile].map(p => realpath(p)));
  if (contains(source, output) || contains(output, source) ||
      [audit, signing].some(p => contains(source, p) || contains(output, p))) throw Error('Separate directories required');
  async function read<T = unknown>(name: string): Promise<T> {
    const path = await realpath(join(source, name));
    if (!contains(source, path)) throw Error('Invalid input path');
    return JSON.parse(await readFile(path, 'utf8'));
  }
  const [acquisition, ledger, alerts, events, area, key, privateKey] = await Promise.all([
    read<Acquisition>('acquisition.json'), read(producerKey(slot)), read('alerts.json'), read('events.json'),
    read('area-notifications/subscriptions.json'), readFile(audit), readFile(signing),
  ]);
  const commit = confirmedOpenCommit(ledger, slot, generated, Date.now());
  if (!isAlertsStore(alerts) || !isAlertEventsStore(events) || !isSubscriptionStore(area)) throw Error('Invalid export');
  const weekend = acquisition.areaEnabled ? await read<{ generatedAt: string }>('weekend-summary.json') : null;
  if (acquisition.areaEnabled ? weekend?.generatedAt !== new Date(generated).toISOString() :
      acquisition.before.weekend !== 'disabled') throw Error('Invalid forecast');
  const rows = exportThresholdRoster(generated, alerts.alerts, events.events, key);
  const active = exportAreaRoster(area.subscriptions, alerts.alerts, events.events, { generated, key });
  const invalid = (stamp: string | null | undefined) => stamp != null &&
    !(Date.parse(stamp) >= 0 && Date.parse(stamp) <= acquisition.finishedAt);
  if (rows.some(r => !isThresholdEvidenceId(r.id) || [r.updatedAt, r.lastEvaluatedAt, r.lastTriggeredAt, r.belowSince,
      r.decisionGeneration, r.attempt?.reservedAt, r.attempt?.generatedAt].some(invalid)) ||
      events.events.some(e => invalid(e.sentAt)) || area.subscriptions.some(r => r.isActive &&
        [r.updatedAt, r.lastTodaySentAt, r.lastWeekendSentAt, r.todayAttempt?.generatedAt,
          r.weekendAttempt?.generatedAt].some(invalid))) throw Error('Inconsistent history');
  const audience = audienceProof(generated, rows, key);
  const proof = areaProof(commit, acquisition.areaEnabled, active, weekend, key);
  const receipt = signCapture(role, { slot, commit, audience, areaSeal: proof.seal },
    acquisition, createPrivateKey(privateKey), key, Date.now());

  async function save(name: string, value: unknown) {
    const path = join(output, name);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    if (await realpath(dirname(path)) !== dirname(path)) throw Error('Invalid staging directory');
    await writeFile(path, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  }
  if (role === 'collector') {
    await save('source/rosters/threshold/' + generated + '.json', rows);
    await save('source/rosters/area/' + generated + '.json', active);
  } else {
    await save('evidence/' + audiencePath(generated), audience);
    await save('evidence/' + areaProofKey(generated), proof);
  }
  // A partial export never gets a receipt.
  await save('evidence/' + capturePath(role, generated), receipt);
  console.log(JSON.stringify({ role, generated, threshold: rows.length, area: active.length }));
}
main().catch(() => {
  console.error('Cannot prepare notification capture. Verify private inputs, keys and unused staging paths.');
  process.exitCode = 2;
});
