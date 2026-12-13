import type { ServerResponse } from 'node:http';
import type { ApiRequest } from '../http';
import { clean, readJsonBody, sendRequestBodyErrorResponse, sendJson } from '../http';
import { consumeRateLimit, getIp, sendRateLimitResponse } from '../rate-limit';
import {
  AreaSubscriptionConflict,
  createAreaNotificationManagementToken,
  createOrUpdateAreaNotificationSubscription,
  DEFAULT_AREA_NOTIFICATION_TRAVEL_MINUTES,
  getAreaNotificationSubscription,
  isAreaNotificationsEnabled,
  updateAreaNotificationSubscription,
  verifyAreaNotificationManagementToken,
} from '../../lib/area-notifications';

export async function handleAreaNotificationCreate(
  request: ApiRequest,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
) {
  if (!isAreaNotificationsEnabled()) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody, 'no-store');
  }

  const rateLimit = consumeRateLimit('alerts', getIp(request));
  if (rateLimit.limited) {
    return sendRateLimitResponse(response, requestId, includeBody, rateLimit);
  }

  try {
    const body = await readJsonBody(request);
    const input = parseCreateInput(body);
    if (!input.ok) {
      return sendJson(response, 400, { requestId, error: 'invalid_subscription', message: input.message }, includeBody, 'no-store');
    }

    const result = await createOrUpdateAreaNotificationSubscription(input.value);
    return sendJson(response, result.created ? 202 : 200, {
      requestId,
      ok: true,
      created: result.created,
      subscription: subscriptionResponse(result.subscription),
    }, includeBody, 'no-store');
  } catch (error) {
    if (error instanceof AreaSubscriptionConflict) {
      return sendJson(response, 409, { requestId, error: 'subscription_conflict',
        message: 'Nearby alerts conflict with another registration. Check your device settings.' }, includeBody, 'no-store');
    }
    const bodyErrorResponse = sendRequestBodyErrorResponse(error, response, requestId, includeBody);
    if (bodyErrorResponse) return bodyErrorResponse;
    console.error('[area-notifications] create failed', { requestId, error });
    return sendJson(response, 502, { requestId, error: 'subscription_create_failed', message: 'Could not save nearby alerts right now.' }, includeBody, 'no-store');
  }
}

export async function handleAreaNotificationPatch(
  request: ApiRequest,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  subscriptionId: string,
) {
  if (!isAreaNotificationsEnabled()) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody, 'no-store');
  }

  const rateLimit = consumeRateLimit('alerts', getIp(request));
  if (rateLimit.limited) {
    return sendRateLimitResponse(response, requestId, includeBody, rateLimit);
  }

  try {
    const body = await readJsonBody(request);
    const managementToken = clean(body?.managementToken, 400);
    const subscription = await getAreaNotificationSubscription(subscriptionId);
    if (!subscription || !managementToken || !verifyAreaNotificationManagementToken(subscription, managementToken)) {
      return sendJson(response, 401, { requestId, error: 'invalid_subscription_token', message: 'This nearby-alert subscription could not be verified.' }, includeBody, 'no-store');
    }

    const patch = parsePatchInput(body);
    if (!patch.ok) {
      return sendJson(response, 400, { requestId, error: 'invalid_subscription', message: patch.message }, includeBody, 'no-store');
    }

    const locationChanged = patch.value.latitude !== undefined
      || patch.value.longitude !== undefined
      || patch.value.locationLabel !== undefined;
    const updated = await updateAreaNotificationSubscription(subscription.id, locationChanged
      ? { ...patch.value, lastTodayEligibleSlugs: [], lastWeekendKey: null }
      : patch.value);
    if (!updated) {
      return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody, 'no-store');
    }

    return sendJson(response, 200, {
      requestId,
      ok: true,
      created: false,
      subscription: subscriptionResponse(updated),
    }, includeBody, 'no-store');
  } catch (error) {
    if (error instanceof AreaSubscriptionConflict) {
      return sendJson(response, 409, { requestId, error: 'subscription_conflict',
        message: 'Nearby alerts conflict with another registration. Check your device settings.' }, includeBody, 'no-store');
    }
    const bodyErrorResponse = sendRequestBodyErrorResponse(error, response, requestId, includeBody);
    if (bodyErrorResponse) return bodyErrorResponse;
    console.error('[area-notifications] patch failed', { requestId, subscriptionId, error });
    return sendJson(response, 502, { requestId, error: 'subscription_update_failed', message: 'Could not update nearby alerts right now.' }, includeBody, 'no-store');
  }
}

function subscriptionResponse(subscription: Awaited<ReturnType<typeof createOrUpdateAreaNotificationSubscription>>['subscription']) {
  return {
    id: subscription.id,
    managementToken: createAreaNotificationManagementToken(subscription),
    locationLabel: subscription.locationLabel,
    maxTravelMinutes: subscription.maxTravelMinutes,
    todayEnabled: subscription.todayEnabled,
    weekendEnabled: subscription.weekendEnabled,
    isActive: subscription.isActive,
  };
}

type Settings = Parameters<typeof createOrUpdateAreaNotificationSubscription>[0];
type Patch = Parameters<typeof updateAreaNotificationSubscription>[1];
type Invalid = { ok: false; message: string };

function parseCreateInput(body: Record<string, unknown> | null): { ok: true; value: Settings } | Invalid {
  const parsed = parsePatchInput(body);
  if (!parsed.ok) return parsed;
  const { expoPushToken, locationLabel, timeZone, latitude, longitude,
    maxTravelMinutes = DEFAULT_AREA_NOTIFICATION_TRAVEL_MINUTES,
    todayEnabled = true, weekendEnabled = true, isActive } = parsed.value;
  if (!expoPushToken || !locationLabel || !timeZone || latitude === undefined || longitude === undefined) {
    return { ok: false, message: 'Push token, location, and timezone are required.' };
  }
  if (isActive === false) return { ok: false, message: 'Use alert settings to disable nearby alerts.' };
  return { ok: true, value: { expoPushToken, locationLabel, timeZone, latitude, longitude,
    maxTravelMinutes, todayEnabled, weekendEnabled } };
}

// Only omitted fields can use defaults. Never coerce opt-outs or overwrite a
// required roster field with undefined when the caller supplied a bad value.
function parsePatchInput(body: Record<string, unknown> | null): { ok: true; value: Patch } | Invalid {
  const value: Patch = {};
  for (const name of ['todayEnabled', 'weekendEnabled', 'isActive'] as const) {
    const field = body?.[name];
    if (field === undefined) continue;
    if (typeof field !== 'boolean') return { ok: false, message: 'Alert switches must be true or false.' };
    value[name] = field;
  }
  for (const [name, min, max] of [['latitude', -90, 90], ['longitude', -180, 180], ['maxTravelMinutes', 30, 360]] as const) {
    const field = body?.[name];
    if (field === undefined) continue;
    if (typeof field !== 'number' || !Number.isFinite(field) || field < min || field > max) {
      return { ok: false, message: 'Location or travel range is outside the supported range.' };
    }
    value[name] = field;
  }
  for (const [name, max] of [['expoPushToken', 320], ['locationLabel', 120], ['timeZone', 80]] as const) {
    const field = body?.[name];
    if (field === undefined) continue;
    if (typeof field !== 'string' || !field.trim() || (name !== 'locationLabel' && field.trim().length > max)) {
      return { ok: false, message: 'Check push token, location, and timezone.' };
    }
    value[name] = field.trim().slice(0, max);
  }
  if (value.timeZone !== undefined) {
    try { new Intl.DateTimeFormat('en-US', { timeZone: value.timeZone }); }
    catch { return { ok: false, message: 'Timezone is invalid.' }; }
  }
  return { ok: true, value };
}
