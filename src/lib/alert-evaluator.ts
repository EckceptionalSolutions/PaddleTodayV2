import {
  alertDeliveryMethod,
  appendRiverAlertEvent,
  findRiverAlertEventByDeliveryKey,
  listRiverAlerts,
  observeAlertPublication,
  getRiverAlertById,
  sameAlertVersion,
  updateRiverAlert,
  type RiverThresholdAlert,
} from './alerts';
import { claimPushRoutes, type PushClaim } from './push-claims';
import { sendRiverAlertEmail } from './alert-email';
import { sendRiverAlertPush } from './alert-push';
import {
  alertSnapshotIneligibility,
  DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
} from './alert-policy';
import { openAlertCommit, getStoredRiverDetailSnapshot, type RiverDetailSnapshot } from './river-snapshots';
import { withJsonStorageLock } from './blob-storage';
import { alertDeliveryPolicy, allowAlertDelivery, AlertNotSent, riverAlertDeliveryKey } from './alert-delivery';

const DEFAULT_COOLDOWN_MS = 12 * 60 * 60 * 1000;
export const DEFAULT_ALERT_REARM_MS = 2 * 60 * 60 * 1000;

export function evaluateRiverAlerts(args: EvaluationOptions = {}) {
  return withJsonStorageLock('river-alert-evaluation', () => evaluateOnce(args));
}

interface EvaluationOptions {
  now?: Date;
  maxSnapshotAgeMs?: number;
  cooldownMs?: number;
  rearmMs?: number;
}

async function evaluateOnce(args: EvaluationOptions) {
  const now = args.now ?? new Date();
  const maxSnapshotAgeMs = args.maxSnapshotAgeMs ?? DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS;
  const cooldownMs = args.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  const rearmMs = args.rearmMs ?? DEFAULT_ALERT_REARM_MS;
  const alerts = await listRiverAlerts({ activeOnly: true });

  const stats = {
    emailMode: alertDeliveryPolicy('email').mode,
    emailHeld: 0,
    pushMode: alertDeliveryPolicy('push').mode,
    pushHeld: 0,
    pushDeferred: 0,
    listed: alerts.length,
    evaluated: 0,
    triggered: 0,
    uncertain: 0,
    recordingFailures: 0,
    recovered: 0,
    skipped: 0,
    emailsSent: 0,
    simulated: 0,
    emailFailures: 0,
    catalogHeld: 0,
    snapshotFailures: 0,
    pushesSent: 0,
    pushFailures: 0,
    resetToBelow: 0,
    stayedAbove: 0,
    pendingRearm: 0,
  };

  const commit = alerts.length ? await openAlertCommit().catch(() => null) : null;
  const isLatest = commit
    ? await observeAlertPublication(commit.publication.generatedAt, now).catch(() => null)
    : null;
  const snapshots = new Map<string, Promise<RiverDetailSnapshot | null>>();
  for (const alert of alerts) {
    const method = alertDeliveryMethod(alert);
    const evaluatedAt = now.toISOString();
    // Keep the subscription and any pending delivery evidence. An unavailable
    // route is a no-send decision only after validating the full publication.
    const catalogHeld = isLatest && commit?.knownUnscored?.has(alert.riverSlug);
    if (catalogHeld) stats.catalogHeld++;
    if (!catalogHeld && !snapshots.has(alert.riverSlug)) {
      const detail = commit && isLatest ? getStoredRiverDetailSnapshot(alert.riverSlug, { publication: commit.publication }) : Promise.resolve(null);
      snapshots.set(alert.riverSlug, detail.catch(() => null).then(snapshot => {
        if (!snapshot || !commit?.matches(alert.riverSlug, snapshot)) {
          console.error('[alerts] snapshot unavailable');
          stats.snapshotFailures++;
          return null;
        }
        return snapshot;
      }));
    }
    const snapshot = catalogHeld ? null : await snapshots.get(alert.riverSlug)!;
    const previous = alert.attempt;
    if (previous?.state === 'pending') {
      // A previous worker may have appended the event and then lost its
      // subscription update. A failed receipt is also proof of a handoff.
      const recorded = await findRiverAlertEventByDeliveryKey(previous.key);
      if (recorded && recorded.alertId === alert.id) {
        const restored = await updateRiverAlert(alert.id, {
          attempt: { ...previous, state: 'recorded' }, lastTriggeredAt: recorded.sentAt,
          lastState: 'at_or_above_threshold', updatedAt: evaluatedAt,
        }, alert);
        if (restored) stats.recovered++;
        else stats.skipped++;
        continue;
      }
      stats.uncertain++;
    }
    if (snapshot && alert.decisionGeneration &&
        Date.parse(snapshot.generatedAt) < Date.parse(alert.decisionGeneration)) {
      stats.skipped++;
      continue;
    }
    const decisionGeneration = snapshot?.generatedAt;
    const update = (patch: Parameters<typeof updateRiverAlert>[1]) =>
      updateRiverAlert(alert.id, { ...patch, decisionGeneration }, alert);
    // An interrupted attempt is not proof of acceptance. Apply its cooldown
    // after a confirmed drop without advancing the last confirmed trigger.
    const state = previous?.state === 'released' ? { ...alert, lastTriggeredAt: previous.reservedAt } : alert;
    const evaluation = evaluateAlertSnapshot(state, snapshot, now, maxSnapshotAgeMs, cooldownMs, rearmMs);
    if (snapshot) stats.evaluated++;
    const held = !allowAlertDelivery(method, snapshot?.generatedAt, now);
    // Keep unresolved handoffs quarantined. A held evaluation must not turn a
    // previously ambiguous send into permission to retry.
    if (held && previous?.state === 'pending') { stats.skipped++; continue; }

    if (evaluation.status === 'skip' || evaluation.status === 'stay_below' || evaluation.status === 'stay_above') {
      if (alert.belowSince) await updateRiverAlert(alert.id, { belowSince: null, lastEvaluatedAt: evaluatedAt }, alert);
      if (evaluation.status === 'skip') stats.skipped++;
      if (evaluation.status === 'stay_above') stats.stayedAbove++;
      continue;
    }

    if (evaluation.status === 'pending_rearm') {
      if (alert.belowSince !== evaluation.belowSince) {
        await update({ belowSince: evaluation.belowSince, lastEvaluatedAt: evaluatedAt });
      }
      stats.pendingRearm++;
      continue;
    }

    if (evaluation.status === 'reset_below') {
      await update({
        attempt: previous?.state === 'pending' ? { ...previous, state: 'released' } : undefined,
        lastState: 'below_threshold',
        belowSince: null,
        lastEvaluatedAt: evaluatedAt,
        updatedAt: evaluatedAt,
      });
      stats.resetToBelow += 1;
      continue;
    }

    if (evaluation.status === 'cooldown') {
      await update({
        lastState: 'at_or_above_threshold',
        belowSince: null,
        lastEvaluatedAt: evaluatedAt,
      });
      stats.skipped += 1;
      continue;
    }

    let reserved: RiverThresholdAlert | null = null;
    let dispatched = false;
    let claim: PushClaim | null = null;
    let uncertainPush = false;
    try {
      const deliveryKey = riverAlertDeliveryKey(alert, evaluation.snapshot);
      const recorded = await findRiverAlertEventByDeliveryKey(deliveryKey);
      if (recorded) {
        await update({
          lastState: 'at_or_above_threshold', belowSince: null, lastTriggeredAt: recorded.sentAt,
          lastEvaluatedAt: evaluatedAt, updatedAt: evaluatedAt,
        });
        stats.recovered++;
        stats.skipped++;
        continue;
      }

      if (previous && Date.parse(evaluation.snapshot.generatedAt) <= Date.parse(previous.generatedAt)) {
        stats.skipped++;
        continue;
      }
      // Leave the crossing available for evaluation on fresh post-release
      // evidence. No reservation, simulated ticket or cooldown for a hold.
      if (held) {
        if (method === 'push') stats.pushHeld++;
        else stats.emailHeld++;
        continue;
      }
      if (method === 'push') {
        claim = await claimPushRoutes(alert.expoPushToken, [alert.riverSlug], args.now ?? new Date());
        if (!claim) { stats.pushDeferred++; continue; }
      }
      const attempt = { key: deliveryKey, generatedAt: evaluation.snapshot.generatedAt, reservedAt: evaluatedAt, state: 'pending' as const };
      reserved = await update({
        attempt, lastState: 'at_or_above_threshold', belowSince: null,
        lastEvaluatedAt: evaluatedAt, updatedAt: evaluatedAt,
      });
      if (!reserved) {
        stats.skipped++;
        continue;
      }
      // Re-read after the claim. Never send on a stale subscription or overwrite
      // a concurrent cancellation. The adapters check readiness at dispatch too.
      if (!await commit?.current().catch(() => false) || !await isLatest?.().catch(() => false)) {
        await updateRiverAlert(alert.id, { attempt: { ...attempt, state: 'rejected' }, lastState: 'below_threshold' }, reserved);
        stats.snapshotFailures++;
        stats.skipped++;
        continue;
      }
      const owned = !claim || await claim.current().catch(() => false);
      const current = await getRiverAlertById(alert.id);
      if (!current?.isActive || !sameAlertVersion(current, reserved)) {
        stats.skipped++;
        continue;
      }
      const sendAt = args.now ?? new Date();
      const lostClaim = !owned || (claim && sendAt.getTime() >= claim.dispatchBy);
      if (lostClaim || alertSnapshotIneligibility(evaluation.snapshot, sendAt, maxSnapshotAgeMs, current.threshold)) {
        if (lostClaim) stats.pushDeferred++;
        await updateRiverAlert(alert.id, { attempt: { ...attempt, state: 'rejected' }, lastState: 'below_threshold' }, reserved);
        stats.skipped++;
        continue;
      }
      uncertainPush = method === 'push';
      const delivery = method === 'push'
        ? await sendRiverAlertPush({ alert: current, snapshot: evaluation.snapshot, now: args.now, maxSnapshotAgeMs })
        : await sendRiverAlertEmail({ alert: current, snapshot: evaluation.snapshot, now: args.now });
      dispatched = true;
      // An observed ticket is still an acceptance if persisting it fails.
      // Never turn that failure into permission to redispatch.
      if (method === 'push') stats.pushesSent++;
      else if (delivery.provider === 'log') stats.simulated++;
      else stats.emailsSent++;
      await appendRiverAlertEvent({
        registration: current.registration,
        alertId: alert.id,
        riverId: alert.riverId,
        riverSlug: alert.riverSlug,
        threshold: alert.threshold,
        triggeredScore: evaluation.snapshot.result.score,
        triggeredLabel: evaluation.snapshot.result.rating,
        message: delivery.subject,
        sentAt: sendAt.toISOString(),
        deliveryMethod: method,
        provider: delivery.provider,
        deliveryId: delivery.id,
        deliveryKey: delivery.deliveryKey,
        deliveryStatus: delivery.deliveryStatus,
      });
      uncertainPush = false;
      await updateRiverAlert(alert.id, {
        attempt: { ...attempt, state: 'recorded' }, lastTriggeredAt: sendAt.toISOString(),
      }, reserved);
      stats.triggered += 1;
    } catch (error) {
      if (reserved?.attempt && !dispatched && error instanceof AlertNotSent) {
        uncertainPush = false;
        // A definite rejection permits a new eligible generation only. If the
        // transition itself fails, the durable pending reservation still wins.
        await updateRiverAlert(alert.id, {
          attempt: { ...reserved.attempt, state: 'rejected' }, lastState: 'below_threshold',
        }, reserved);
      } else if (reserved) {
        stats.uncertain++;
      }
      console.error('[alerts] delivery failed', {
        deliveryMethod: method,
        category: dispatched ? 'recording_failed'
          : error instanceof Error && error.message === 'push_configuration' ? 'push_configuration'
          : error instanceof Error && error.message.includes('HTTP 429') ? 'rate_limited' : 'delivery_or_recording_failed',
      });
      if (dispatched) {
        stats.recordingFailures++;
      } else if (method === 'push') {
        stats.pushFailures += 1;
      } else {
        stats.emailFailures += 1;
      }
    } finally {
      if (claim && !uncertainPush) await claim.release().catch(() => { stats.recordingFailures++; });
    }
  }

  return { ...stats, generationMs: commit ? Date.parse(commit.publication.generatedAt) : null };
}

export function evaluateAlertSnapshot(
  alert: Pick<RiverThresholdAlert, 'threshold' | 'lastState' | 'belowSince' | 'lastTriggeredAt'>,
  snapshot: RiverDetailSnapshot | null,
  now: Date,
  maxSnapshotAgeMs: number = DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
  cooldownMs: number = DEFAULT_COOLDOWN_MS,
  rearmMs: number = DEFAULT_ALERT_REARM_MS
):
  | { status: 'skip'; reason: string }
  | { status: 'stay_below'; reason: string }
  | { status: 'stay_above'; reason: string }
  | { status: 'pending_rearm'; reason: string; belowSince: string }
  | { status: 'reset_below'; reason: string }
  | { status: 'cooldown'; reason: string; snapshot: RiverDetailSnapshot }
  | { status: 'trigger'; reason: string; snapshot: RiverDetailSnapshot } {
  const ineligibility = alertSnapshotIneligibility(snapshot, now, maxSnapshotAgeMs, alert.threshold);
  if ((ineligibility && ineligibility !== 'below_threshold') || !snapshot) {
    return { status: 'skip', reason: ineligibility ?? 'missing_snapshot' };
  }

  if (ineligibility === 'below_threshold') {
    if (alert.lastState === 'at_or_above_threshold') {
      // Delayed reads of the same evidence cannot extend the observed drop.
      const observed = Date.parse(snapshot.generatedAt);
      const belowSince = validTimestamp(alert.belowSince) ?? observed;
      if (observed - belowSince < rearmMs) {
        return {
          status: 'pending_rearm',
          reason: 'awaiting_sustained_drop',
          belowSince: new Date(belowSince).toISOString(),
        };
      }
      return { status: 'reset_below', reason: 'dropped_below_threshold' };
    }
    return { status: 'stay_below', reason: 'still_below_threshold' };
  }

  if (alert.lastState === 'at_or_above_threshold') {
    return { status: 'stay_above', reason: 'already_above_threshold' };
  }

  if (withinCooldown(alert.lastTriggeredAt, now, cooldownMs)) {
    return { status: 'cooldown', reason: 'cooldown_active', snapshot };
  }

  return { status: 'trigger', reason: 'crossed_threshold', snapshot };
}

function withinCooldown(lastTriggeredAt: string | null, now: Date, cooldownMs: number) {
  if (!lastTriggeredAt) {
    return false;
  }

  const parsed = Date.parse(lastTriggeredAt);
  if (!Number.isFinite(parsed)) {
    return false;
  }

  return now.getTime() - parsed < cooldownMs;
}

function validTimestamp(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
