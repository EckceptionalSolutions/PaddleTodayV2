import {
  appendRiverAlertEvent,
  findRiverAlertEventByDeliveryKey,
  listRiverAlerts,
  getRiverAlertById,
  updateRiverAlert,
  type RiverThresholdAlert,
} from './alerts';
import { sendRiverAlertEmail } from './alert-email';
import { sendRiverAlertPush } from './alert-push';
import {
  alertSnapshotIneligibility,
  DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
} from './alert-policy';
import { getStoredRiverDetailSnapshot, type RiverDetailSnapshot } from './river-snapshots';
import { withJsonStorageLock } from './blob-storage';
import { riverAlertDeliveryKey } from './alert-delivery';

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
    evaluated: 0,
    triggered: 0,
    skipped: 0,
    emailsSent: 0,
    simulated: 0,
    emailFailures: 0,
    snapshotFailures: 0,
    pushesSent: 0,
    pushFailures: 0,
    resetToBelow: 0,
    stayedAbove: 0,
    pendingRearm: 0,
  };

  const snapshots = new Map<string, Promise<RiverDetailSnapshot | null>>();
  for (const alert of alerts) {
    stats.evaluated += 1;
    const evaluatedAt = now.toISOString();
    if (!snapshots.has(alert.riverSlug)) {
      snapshots.set(alert.riverSlug, getStoredRiverDetailSnapshot(alert.riverSlug).catch(() => null).then(snapshot => {
        if (!snapshot) {
          console.error('[alerts] snapshot unavailable');
          stats.snapshotFailures++;
        }
        return snapshot;
      }));
    }
    const snapshot = await snapshots.get(alert.riverSlug)!;
    const evaluation = evaluateAlertSnapshot(alert, snapshot, now, maxSnapshotAgeMs, cooldownMs, rearmMs);

    if (evaluation.status === 'skip' || evaluation.status === 'stay_below' || evaluation.status === 'stay_above') {
      if (alert.belowSince) await updateRiverAlert(alert.id, { belowSince: null, lastEvaluatedAt: evaluatedAt });
      if (evaluation.status === 'skip') stats.skipped++;
      if (evaluation.status === 'stay_above') stats.stayedAbove++;
      continue;
    }

    if (evaluation.status === 'pending_rearm') {
      if (alert.belowSince !== evaluation.belowSince) {
        await updateRiverAlert(alert.id, { belowSince: evaluation.belowSince, lastEvaluatedAt: evaluatedAt });
      }
      stats.pendingRearm++;
      continue;
    }

    if (evaluation.status === 'reset_below') {
      await updateRiverAlert(alert.id, {
        lastState: 'below_threshold',
        belowSince: null,
        lastEvaluatedAt: evaluatedAt,
        updatedAt: evaluatedAt,
      });
      stats.resetToBelow += 1;
      continue;
    }

    if (evaluation.status === 'cooldown') {
      await updateRiverAlert(alert.id, {
        lastState: 'at_or_above_threshold',
        belowSince: null,
        lastEvaluatedAt: evaluatedAt,
      });
      stats.skipped += 1;
      continue;
    }

    try {
      const deliveryKey = riverAlertDeliveryKey(alert, evaluation.snapshot);
      const recordedDelivery = await findRiverAlertEventByDeliveryKey(deliveryKey);
      if (recordedDelivery?.deliveryStatus === 'accepted' || recordedDelivery?.deliveryStatus === 'delivered'
          || recordedDelivery?.deliveryStatus === 'unresolved' || recordedDelivery?.deliveryStatus === 'simulated') {
        await updateRiverAlert(alert.id, {
          lastState: 'at_or_above_threshold',
          belowSince: null,
          lastTriggeredAt: evaluatedAt,
          lastEvaluatedAt: evaluatedAt,
          updatedAt: evaluatedAt,
        });
        console.warn('[alerts] recovered recorded delivery without resending');
        stats.skipped += 1;
        continue;
      }

      const current = await getRiverAlertById(alert.id);
      if (!current?.isActive || current.updatedAt !== alert.updatedAt || current.lastState !== alert.lastState) {
        stats.skipped++;
        continue;
      }
      const delivery = alert.deliveryMethod === 'push'
        ? await sendRiverAlertPush({ alert, snapshot: evaluation.snapshot, now: args.now })
        : await sendRiverAlertEmail({ alert, snapshot: evaluation.snapshot, now: args.now });
      await appendRiverAlertEvent({
        alertId: alert.id,
        riverId: alert.riverId,
        riverSlug: alert.riverSlug,
        threshold: alert.threshold,
        triggeredScore: evaluation.snapshot.result.score,
        triggeredLabel: evaluation.snapshot.result.rating,
        message: delivery.subject,
        sentAt: now.toISOString(),
        deliveryMethod: alert.deliveryMethod ?? 'email',
        provider: delivery.provider,
        deliveryId: delivery.id,
        deliveryKey: delivery.deliveryKey,
        deliveryStatus: delivery.deliveryStatus,
      });
      await updateRiverAlert(alert.id, {
        lastState: 'at_or_above_threshold',
        belowSince: null,
        lastTriggeredAt: evaluatedAt,
        lastEvaluatedAt: evaluatedAt,
        updatedAt: evaluatedAt,
      });
      stats.triggered += 1;
      if (alert.deliveryMethod === 'push') {
        stats.pushesSent += 1;
      } else if (delivery.provider === 'log') {
        stats.simulated++;
      } else {
        stats.emailsSent += 1;
      }
    } catch (error) {
      console.error('[alerts] delivery failed', {
        deliveryMethod: alert.deliveryMethod ?? 'email',
        category: error instanceof Error && error.message === 'push_configuration' ? 'push_configuration'
          : error instanceof Error && error.message.includes('HTTP 429') ? 'rate_limited' : 'delivery_or_recording_failed',
      });
      if (alert.deliveryMethod === 'push') {
        stats.pushFailures += 1;
      } else {
        stats.emailFailures += 1;
      }
    }
  }

  return stats;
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
      const belowSince = validTimestamp(alert.belowSince) ?? now.getTime();
      if (now.getTime() - belowSince < rearmMs) {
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
