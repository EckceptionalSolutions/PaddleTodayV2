// Local, private projection only. Never read configured subscriptions or send.
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { isAlertsStore, isAlertEventsStore } from '../src/lib/alerts';
import { exportAreaRoster } from '../src/lib/area-export';
import { areaRefresh } from '../src/lib/area-shadow';
import { isSubscriptionStore } from '../src/lib/area-notifications';
import { contains } from './lib/notification-files';

const stores = ['alerts', 'events', 'subscriptions', 'configuration'] as const;
type Revisions = Record<typeof stores[number], string>;
type RefreshInput = { generated: number; startedAt: number; finishedAt: number; areaEnabled: boolean;
  before: Revisions; after: Revisions };

async function main() {
  const [input, output, generation, keyFile, ...extra] = process.argv.slice(2);
  if (!input || !output || !keyFile || extra.length || !/^\d+$/.test(generation)) throw Error('Arguments');
  const generated = Number(generation);
  const [source, stage, audit] = await Promise.all([input, dirname(output), keyFile].map(p => realpath(p)));
  if (contains(source, stage) || contains(stage, source) || contains(source, audit) || contains(stage, audit)) {
    throw Error('Separate private directories required');
  }
  async function read<T = unknown>(name: string): Promise<T> {
    const path = await realpath(join(source, name));
    if (!contains(source, path)) throw Error('Invalid input path');
    return JSON.parse(await readFile(path, 'utf8'));
  }
  const [copy, alerts, events, area, key] = await Promise.all([
    read<RefreshInput>('refresh.json'), read('alerts.json'), read('events.json'),
    read('area-notifications/subscriptions.json'), readFile(audit),
  ]);
  if (copy.generated !== generated || copy.finishedAt > Date.now() ||
      !stores.every(s => typeof copy.before[s] === 'string' && copy.before[s].trim() && copy.before[s] === copy.after[s]) ||
      !isAlertsStore(alerts) || !isAlertEventsStore(events) || !isSubscriptionStore(area)) throw Error('Invalid refresh');
  const invalid = (stamp: string | null | undefined) => stamp != null &&
    !(Date.parse(stamp) >= 0 && Date.parse(stamp) <= copy.finishedAt);
  if (alerts.alerts.some(a => invalid(a.updatedAt) || invalid(a.attempt?.reservedAt)) ||
      events.events.some(e => invalid(e.sentAt)) || area.subscriptions.some(a => invalid(a.updatedAt))) {
    throw Error('Inconsistent refresh');
  }
  const members = exportAreaRoster(area.subscriptions, alerts.alerts, events.events, { generated, key });
  const refresh = areaRefresh({ generated, startedAt: copy.startedAt, observedAt: copy.finishedAt,
    enabled: copy.areaEnabled, members }, key);
  await writeFile(join(stage, basename(output)), JSON.stringify(refresh), { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ generated, members: members.length }));
}

main().catch(() => {
  console.error('Cannot prepare area recheck. Verify private inputs, revisions and unused output path.');
  process.exitCode = 2;
});
