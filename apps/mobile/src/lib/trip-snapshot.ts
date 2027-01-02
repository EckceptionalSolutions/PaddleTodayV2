import { encodeSharedTripPlan, type SharedTripPlanInput } from '@paddletoday/api-contract';

// The website can return HTTP 200 with a paused-features page. Check the
// anonymous shell only. No trip fields, fragments or account state go to it.
export async function tripSnapshotMessage(plan: SharedTripPlanInput, webUrl: string, request = fetch) {
  const text = [
    'Trip plan: ' + plan.routeName,
    'Put-in: ' + plan.putInName,
    'Take-out: ' + plan.takeOutName,
    'Launch: ' + plan.launchLocal + ' (' + plan.timeZone + ')',
    'Confirm access and conditions before leaving. PaddleToday does not monitor this trip.',
  ].join('\n');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  try {
    const shell = new URL('/share/trip/', webUrl).toString();
    const response = await request(shell, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    if (!response.ok || response.redirected || !/<article\b[^>]*\sdata-shared-trip[\s=>]/i.test(await response.text())) return text;
    return text + '\n\nOpen the read-only plan: ' + encodeSharedTripPlan(plan, shell);
  } catch {
    return text;
  } finally {
    clearTimeout(timeout);
  }
}
