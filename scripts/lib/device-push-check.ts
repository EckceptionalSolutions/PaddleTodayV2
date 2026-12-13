import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AlertNotSent, expoAcceptanceId } from '../../src/lib/alert-delivery';
import { reconcileExpoPushReceipts, type ReceiptEvent } from '../../src/lib/expo-push-receipts';

const url = 'https://exp.host/--/api/v2/push/send';
const probeId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const tokenPattern = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]+\]$/;
const title = 'PaddleToday notification test';
const body = 'Test only. Open the route to check current conditions.';
const bind = (id: string, token: string, slug: string) =>
  createHash('sha256').update(JSON.stringify([id, token, slug])).digest('hex');

interface Options {
  directory: string;
  token?: string;
  validRoute: (slug: string) => boolean;
  fetchImpl: typeof fetch;
  now?: Date;
}

// A test has no subscription, crossing, recommendation or production event.
// Keep its private receipt ticket separate from the permanent send claim.
export async function runDeviceCheck(args: string[], options: Options) {
  const { directory, token, fetchImpl } = options;
  const now = options.now ?? new Date();
  const timestamp = now.toISOString();
  const save = (name: string, data: unknown) => writeFile(join(directory, name), JSON.stringify(data),
    { flag: 'wx', mode: 0o600 });
  const read = async (name: string) => JSON.parse(await readFile(join(directory, name), 'utf8'));
  const command = args.length === 1 && args[0].match(/^--(send-test|receipt)=(.+)$/);
  if (!command) {
    // Unknown arguments, including raw tokens, cannot select a real destination.
    if (args.some(arg => !/^(--dry-run(?:=true)?|--threshold=(?:good|strong)|--slug=[a-z0-9-]+)$/.test(arg))) {
      throw new Error('Invalid device check options');
    }
    const slug = args.find(arg => arg.startsWith('--slug='))?.slice(7) ?? 'rice-creek-peltier-to-long-lake';
    if (!options.validRoute(slug)) throw new Error('Unknown route');
    const preview = { status: 'preview', title, body, url: '/river/' + slug };
    if (!token) return preview;
    if (!tokenPattern.test(token)) throw new Error('Invalid device');
    const id = randomUUID();
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await save(id + '.preview', { slug, created: timestamp, binding: bind(id, token, slug) });
    return { ...preview, id };
  }

  const [, action, id] = command;
  if (!probeId.test(id)) throw new Error('Invalid device check');
  if (action === 'receipt') {
    const prior = await read(id + '.outcome').catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (prior) {
      if (prior.id !== id || !['provider_confirmed', 'configuration_failure', 'provider_failed', 'unresolved'].includes(prior.status)) {
        throw new Error('Invalid device check result');
      }
      return { id, status: String(prior.status), devicePresentation: null };
    }
    const event: ReceiptEvent = await read(id + '.ticket');
    if (event.id !== id || event.provider !== 'expo' || event.deliveryStatus !== 'accepted' ||
        !event.deliveryId || !Number.isFinite(Date.parse(event.sentAt))) throw new Error('No verified ticket');
    const stats = await reconcileExpoPushReceipts(async () => [event], { now, fetchImpl }, {
      settle: async changes => ({ applied: changes, conflicts: 0 }),
      invalidate: async () => 0,
      lookupError: 'Device test receipt unavailable',
    });
    const status = stats.delivered ? 'provider_confirmed' : stats.configurationFailures ? 'configuration_failure'
      : stats.failed ? 'provider_failed' : stats.expired ? 'unresolved' : 'pending';
    if (status !== 'pending') await save(id + '.outcome', { id, status, timestamp });
    return { id, status, devicePresentation: null };
  }

  // npm consumes --dry-run before the argument separator and forwards it
  // through the environment instead. Fail before claiming the preview.
  if (process.env.npm_config_dry_run) throw new Error('Device test blocked by npm dry-run');
  if (!token || !tokenPattern.test(token)) throw new Error('Missing device');
  const { slug, created, binding } = await read(id + '.preview');
  const age = now.getTime() - Date.parse(created);
  if (!(age >= 0 && age < 15 * 60_000) || !options.validRoute(slug) || binding !== bind(id, token, slug)) {
    throw new Error('Stale or mismatched device test');
  }
  // Exclusive create before the only POST. A timeout or interrupted ticket
  // write must not let a retry send a second notification for this preview.
  await save(id + '.claimed', { timestamp });
  try {
    const response = await fetchImpl(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ to: token, title, body, data: { url: '/river/' + slug },
        channelId: 'river-alerts', sound: 'default', expiration: Math.floor(now.getTime() / 1000) + 120 }),
    });
    if (!response.ok) return { id, status: response.status === 429 ? 'rate_limited' : 'unknown' };
    const deliveryId = expoAcceptanceId(await response.json());
    await save(id + '.ticket', { id, sentAt: timestamp, provider: 'expo', deliveryStatus: 'accepted', deliveryId });
    return { id, status: 'ticket_accepted', devicePresentation: null };
  } catch (error) {
    const status = error instanceof AlertNotSent
      ? error.message === 'push_configuration' ? 'configuration_failure' : 'rejected'
      : 'unknown';
    return { id, status };
  }
}
