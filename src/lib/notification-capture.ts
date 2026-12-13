// Only local copies. Each role signs its own acquisition on a separate host.
// The observer receives two pinned public keys and never needs the private keys.
import { createHash, createHmac, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import type { ProducerCommit } from './alert-producer-inventory';
import type { LocalReader } from './alert-publication';
import { audiencePath, readAudience, type AudienceProof } from './alert-audience';

const roles = ['collector', 'witness'] as const;
type Role = typeof roles[number];
export type CapturePins = Record<Role, KeyObject>;
export type CaptureBinding = { digest: string; ready: number; audienceMac: string; areaSeal: string };
export const capturePath = (role: Role, generated: number) => 'captures/' + role + '/' + generated + '.json';
const hash = (data: string) => createHash('sha256').update(data).digest('hex');
const digest = (value: string) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const time = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function capturePins(value: Record<Role, string>): CapturePins {
  function pin(pem: string) {
    if (typeof pem !== 'string' || !/^-----BEGIN PUBLIC KEY-----\s+[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----$/.test(pem.trim())) throw Error('Public key required');
    const key = createPublicKey(pem);
    if (key.asymmetricKeyType !== 'ed25519') throw Error('Invalid capture identity');
    return key;
  }
  if (!value || Object.keys(value).length !== 2) throw Error('Unexpected capture identities');
  const collector = pin(value.collector), witness = pin(value.witness);
  if (collector.equals(witness)) throw Error('Distinct capture identities required');
  return { collector, witness };
}

const stores = ['alerts', 'events', 'subscriptions', 'configuration', 'weekend'] as const;
type Versions = Record<typeof stores[number], string>;
export interface Acquisition {
  slot: number; generated: number; areaEnabled: boolean; captureId: string;
  startedAt: number; finishedAt: number; before: Versions; after: Versions;
}
type Receipt = {
  id: string; revision: string; startedAt: number; finishedAt: number; signedAt: number; signature: string;
};
type Context = { slot: number; commit: ProducerCommit; audience: AudienceProof; areaSeal: string };

function statement(role: Role, ctx: Context, r: Omit<Receipt, 'signature'>, now: number) {
  const { slot, commit: c, audience: a, areaSeal } = ctx;
  if (c.writeStarted === undefined || !digest(areaSeal) || !digest(a.audienceMac) || a.generated !== c.generated ||
      !time(a.recipients) || (c.activeRecipients !== null && a.recipients !== c.activeRecipients) ||
      !digest(r.id) || !digest(r.revision) || ![r.startedAt, r.finishedAt, r.signedAt, now].every(time) ||
      r.startedAt < c.generated || r.startedAt > c.writeStarted || r.finishedAt < c.published ||
      r.finishedAt > r.signedAt || r.signedAt > now) throw Error('Invalid publication capture');
  return Buffer.from(JSON.stringify(['notification-capture-v1', role, slot, c.generated, c.manualStartedAt,
    c.writeStarted, c.published, c.summaryHash, c.detailManifest, r.id, r.revision, r.startedAt, r.finishedAt,
    r.signedAt, a.recipients, a.audienceMac, areaSeal]));
}

export function signCapture(role: Role, ctx: Context, acquisition: Acquisition, signingKey: KeyObject,
  auditKey: Uint8Array, now: number): Receipt {
  if (!roles.includes(role) || signingKey.type !== 'private' || signingKey.asymmetricKeyType !== 'ed25519' ||
      auditKey.byteLength !== 32 || acquisition.slot !== ctx.slot || acquisition.generated !== ctx.commit.generated ||
      typeof acquisition.areaEnabled !== 'boolean' || typeof acquisition.captureId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(acquisition.captureId)) throw Error('Invalid acquisition');
  const versions = stores.map(store => {
    const v = acquisition.before[store];
    if (typeof v !== 'string' || !v.trim() || v !== acquisition.after[store]) throw Error('Unstable source revision');
    return v;
  });
  const revision = createHmac('sha256', auditKey).update(JSON.stringify(['source-v1', acquisition.areaEnabled, versions])).digest('hex');
  const record = { id: hash(acquisition.captureId), revision, startedAt: acquisition.startedAt,
    finishedAt: acquisition.finishedAt, signedAt: now };
  return { ...record, signature: sign(null, statement(role, ctx, record, now), signingKey).toString('hex') };
}

// Require the independent threshold record even for an empty roster. The area
// seal also authenticates the effective setting, including a disabled decision.
export async function verifyCapture(reader: LocalReader, slot: number, commit: ProducerCommit, areaSeal: string,
  pins: CapturePins, now: number): Promise<CaptureBinding> {
  if (reader.kind !== 'local' || pins.collector.equals(pins.witness)) throw Error('Untrusted capture');
  const raw = await reader.readJson<AudienceProof>(audiencePath(commit.generated));
  const audience = raw && readAudience(raw, commit.generated, raw.recipients);
  if (!audience) throw Error('Missing capture audience');
  const records = await Promise.all(roles.map(async role => {
    const record = await reader.readJson<Receipt>(capturePath(role, commit.generated));
    if (!record || typeof record.signature !== 'string' || !/^[0-9a-f]{128}$/.test(record.signature) ||
        !verify(null, statement(role, { slot, commit, audience, areaSeal }, record, now),
          pins[role], Buffer.from(record.signature, 'hex'))) throw Error('Unverified capture');
    return record;
  }));
  const [a, b] = records;
  if (a.id === b.id || a.revision !== b.revision) throw Error('Conflicting captures');
  return { digest: hash(a.signature + b.signature), ready: Math.max(a.signedAt, b.signedAt),
    audienceMac: audience.audienceMac, areaSeal };
}
