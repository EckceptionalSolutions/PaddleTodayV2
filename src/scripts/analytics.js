import { decisionDayKey, decisionVisit } from '@paddletoday/api-contract';
import { EMBED_REFERRAL_STORAGE_KEY, resolveEmbedReferral, embedReferralProperties } from '../lib/embed-referrals';

const ANALYTICS_EVENT_ATTRIBUTE = 'data-analytics-event';
function allowsAnalytics() {
  if (document.body?.dataset.analyticsEnabled !== 'true' || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
  try { return !localStorage.getItem('umami.disabled'); } catch { return false; }
}
const analyticsAllowed = allowsAnalytics();
let referral = null;
let referralLookup;
async function loadReferral() {
  let stored = null;
  try { stored = sessionStorage.getItem(EMBED_REFERRAL_STORAGE_KEY); } catch { /* Storage may be blocked. */ }
  const resolved = resolveEmbedReferral(new URL(location.href), stored, document.referrer);
  try { sessionStorage.removeItem(EMBED_REFERRAL_STORAGE_KEY); } catch { /* Optional storage. */ }
  const candidate = resolved.referral;
  if (!candidate) return;
  // Check both arrivals and previously stored attribution against the current build.
  const controller = new AbortController();
  referralLookup = controller;
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch('/embed-attribution.json', {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    if (!response.ok) return;
    const { routes, partners } = await response.json();
    if (controller.signal.aborted || !allowsAnalytics()) return;
    if (!Array.isArray(routes) || !routes.includes(candidate.sourceRoute) || !Array.isArray(partners)) return;
    referral = { ...candidate, partner: partners.includes(candidate.partner) ? candidate.partner : 'unattributed' };
    try { sessionStorage.setItem(EMBED_REFERRAL_STORAGE_KEY, JSON.stringify(referral)); } catch { /* Optional storage. */ }
  } finally {
    clearTimeout(timeout);
    referralLookup = undefined;
    flushEvents();
  }
  if (resolved.arrival) trackEvent('Route card referral');
}

// The deferred provider may load after page modules. Retain a small startup
// queue so a slow tracker does not systematically lose referral arrivals.
const pendingEvents = [];
const trackerDeadline = Date.now() + 15_000;
let trackerTimer;

function analyticsEnabled() {
  return analyticsAllowed && typeof window.umami?.track === 'function';
}

function sendEvent(name, properties) {
  try {
    const pending = name ? window.umami.track(name, properties) : window.umami.track();
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch { /* Analytics must never interrupt a successful action. */ }
}

function flushEvents() {
  clearTimeout(trackerTimer);
  trackerTimer = undefined;
  if (!analyticsAllowed || !allowsAnalytics()) {
    pendingEvents.length = 0;
    return;
  }
  if (referralLookup) return; // Its finally block resumes the queue, including on timeout.
  if (analyticsEnabled()) {
    for (const { name, properties } of pendingEvents.splice(0)) {
      sendEvent(name, name && !outcomeEvents.has(name) ? eventData(properties) : properties);
    }
  } else if (pendingEvents.length && Date.now() < trackerDeadline) {
    trackerTimer = setTimeout(flushEvents, 250);
  } else pendingEvents.length = 0;
}

document.querySelector('script[data-website-id]')?.addEventListener('load', flushEvents, { once: true });
window.addEventListener('pagehide', () => {
  referralLookup?.abort();
  clearTimeout(trackerTimer);
  pendingEvents.length = 0;
});

const outcomeEvents = new Set([
  'route_save_added', 'route_save_removed', 'route_save_restored', 'route_save_failed',
  'trip_share_cancelled', 'trip_share_handoff', 'trip_share_unavailable', 'trip_share_copied',
  'decision_viewed', 'decision_return_28d', 'decision_recheck', 'decision_recheck_failed',
  'trip_prepared', 'trip_prepare_failed', 'decision_dated',
]);
const allowedEvents = new Set([
  ...outcomeEvents,
  "Dismiss app download",
  "Download route share card",
  "Edit location",
  "Explore filter render",
  "Explore map render",
  "Explore map results expanded",
  "Export GPX",
  "Guide-to-route click",
  "Open app download",
  "Open condition report",
  "Open photo contribution",
  "Open related route",
  "Open request email",
  "Open route",
  "Open route alert",
  "Open route directions",
  "Open route map",
  "Open route planner",
  "Open route update",
  "Open route update email",
  "Open site search",
  "Route card referral",
  "Route planner view",
  "Route view",
  "Select route segment",
  "Share float plan",
  "Share route",
  "Submit condition report",
  "Submit location search",
  "Submit route alert",
  "Submit route photos",
  "Submit route request",
  "Toggle favorite",
  "Use current location",
  "View app download",
  "corridor_trip_selected",
  "river_hub_no_results",
  "river_hub_viewed",
]);

// Use the generated page path even after a search, history update or fragment navigation.
const publicPath = document.body?.dataset.publicPath;
const routeSlug = document.querySelector('[data-river-detail]')?.dataset.riverSlug;
const dimensions = {
  platform: ['android', 'ios', 'web'],
  threshold: ['good', 'strong'],
  label: ['save', 'unsave'],
  readiness: ['ready', 'verify', 'skip', 'withheld'],
  live_data_overall: ['live', 'degraded', 'offline'],
  score_eligibility: ['scored', 'planning'],
};

function eventData(properties) {
  const data = { ...embedReferralProperties(referral) };
  if (routeSlug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(routeSlug)) data.route = routeSlug;
  for (const [key, values] of Object.entries(dimensions)) {
    if (values.includes(properties?.[key])) data[key] = properties[key];
  }
  const ms = properties?.duration_ms;
  if (Number.isInteger(ms) && ms >= 0 && ms <= 600000) data.duration_ms = ms;
  return data;
}

// Tracker auto-collection is off. Rebuild even a custom event before serialization.
window.paddleTelemetry = (type, payload) => {
  if (!analyticsAllowed || !publicPath || !allowsAnalytics() || type !== 'event') return null;
  if (payload.name && !allowedEvents.has(payload.name)) return null;
  if (payload.name === 'Open route directions') {
    // Only validated referral tags. Never serialize the map URL or selected access points.
    return { website: payload.website, hostname: location.hostname, url: '/rivers/', name: payload.name, data: { ...embedReferralProperties(referral) } };
  }
  if (outcomeEvents.has(payload.name)) {
    return { website: payload.website, hostname: location.hostname, url: '/rivers/', name: payload.name, data: {} };
  }
  const page = { website: payload.website, hostname: location.hostname, url: publicPath };
  return payload.name ? { ...page, name: payload.name, data: eventData(payload.data) } : page;
};

function eventProperties(element) {
  const route = document.querySelector('[data-river-detail]')?.dataset;
  return {
    platform: element.dataset.analyticsPlatform || element.closest('[data-platform]')?.dataset.platform,
    threshold: element.dataset.alertSubmit,
    label: element.dataset.analyticsLabel,
    readiness: route?.routeReadiness,
    live_data_overall: route?.routeLiveDataOverall,
    score_eligibility: route?.routeScoreEligibility,
  };
}

export async function recordDecisionView() {
  if (!analyticsAllowed || !publicPath || !allowsAnalytics()) return;
  trackEvent('decision_viewed');
  const now = Date.now();
  function recordDay() {
    if (!allowsAnalytics()) return;
    const visit = decisionVisit(localStorage.getItem(decisionDayKey), now);
    if (!visit.changed) return;
    localStorage.setItem(decisionDayKey, visit.day);
    if (visit.returning) trackEvent('decision_return_28d');
  }
  try {
    if (navigator.locks) await navigator.locks.request(decisionDayKey, recordDay);
    else recordDay();
  } catch { /* Storage or locking unavailable. Skip the return count. */ }
}

export function trackEvent(name, properties = {}) {
  try {
    if (!allowedEvents.has(name)) return;
    enqueueEvent(name, outcomeEvents.has(name) ? {} : eventData(properties));
  } catch { /* Ignore malformed optional metadata. */ }
}

function enqueueEvent(name, data) {
  try {
    if (!analyticsAllowed || !publicPath || !allowsAnalytics()) return;
    // A fast action can beat referral validation. Never delay the action itself
    // or attach partner information to the separate anonymous outcome.
    if (analyticsEnabled() && (!referralLookup || outcomeEvents.has(name))) {
      flushEvents();
      sendEvent(name, data);
    } else if (Date.now() < trackerDeadline && pendingEvents.length < 32) {
      pendingEvents.push({ name, properties: data });
      if (!trackerTimer) flushEvents();
    }
  } catch {
    // Tracking is optional; keep the user's action successful.
  }
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest(`[${ANALYTICS_EVENT_ATTRIBUTE}]`) : null;

  if (!(target instanceof HTMLElement)) {
    return;
  }

  const name = target.dataset.analyticsEvent;
  if (!name) {
    return;
  }

  if (name === 'Open route directions' && (event.defaultPrevented || !(target instanceof HTMLAnchorElement)
    || target.hidden || !target.hasAttribute('href') || target.getAttribute('aria-disabled') === 'true')) return;
  trackEvent(name, eventProperties(target));
});

document.addEventListener('submit', (event) => {
  const target = event.target instanceof Element ? event.target.closest(`[${ANALYTICS_EVENT_ATTRIBUTE}]`) : null;

  if (!(target instanceof HTMLElement)) {
    return;
  }

  const name = target.dataset.analyticsEvent;
  if (!name) {
    return;
  }

  const submitter = event.submitter instanceof HTMLElement ? event.submitter : null;
  trackEvent(name, eventProperties(submitter ?? target));
});

enqueueEvent(null);
if (analyticsAllowed) void loadReferral().catch(() => {});
