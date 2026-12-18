import { validCost } from "./lib/operation-totals";
import { cohortRetention, mobileEvents as PRODUCT_EVENTS, webEvents as WEB_CONVERSIONS, decisionTable, eventCoverage, observedCount, providerCount, reportingDay } from "./lib/decision-metrics";
import { tripLocalEpoch } from "../packages/api-contract/src/trips";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { createSign } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const DAY_MS = 24 * 60 * 60 * 1000;
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/webmasters.readonly",
].join(" ");
type SourceResult<T> =
  | { status: "ready"; value: T }
  | { status: "manual"; reason: string; value?: T }
  | { status: "pending"; reason: string }
  | { status: "error"; error: string };

type DateWindow = {
  start: Date;
  end: Date;
  startDate: string;
  endDate: string;
};

type AnalyticsRow = {
  dimensions: Record<string, string>;
  metrics: Record<string, number>;
};

type AnalyticsReport = {
  rows: AnalyticsRow[];
  totals: Record<string, number>;
};

type MetricItem = { name: string; value: number | null };

async function main() {
  const generatedAt = new Date();
  const windows = reportingWindows(readArg("--as-of"), generatedAt);
  const pageUrl = process.env.METRICS_PAGE_URL?.trim();
  const startDate = process.env.METRICS_PAGE_START?.trim();
  const endDate = process.env.METRICS_PAGE_END?.trim();
  if (pageUrl) requirePublicPage(pageUrl);
  const googleToken = await loadGoogleAccessToken();
  let exactPage;
  if (pageUrl || startDate || endDate) {
    if (!pageUrl ||
        !startDate || !endDate || !validDay(startDate) || !validDay(endDate) || startDate > endDate) {
      throw new Error("Supply an exact PaddleToday URL and an ordered pair of YYYY-MM-DD dates.");
    }
    exactPage = googleToken.status === "ready"
      ? await measureExactPage(googleToken.value, pageUrl, startDate, endDate)
      : { pageUrl, startDate, endDate, performance: googleToken, inspection: googleToken };
  }

  const [firebase, mobileActivation, searchConsole, umami, operations] = await Promise.all([
    loadFirebaseAnalytics(googleToken, windows),
    loadMobileActivation(googleToken, windows.current),
    loadSearchConsole(googleToken, windows),
    loadUmami(windows),
    loadOperations(),
  ]);

  const report = {
    schemaVersion: 3,
    generatedAt: generatedAt.toISOString(),
    period: {
      cadence: "weekly",
      timezone: reportingTimeZone(),
      current: windowJson(windows.current),
      previous: windowJson(windows.previous),
      note: "Uses the latest completed Sunday-Saturday week so delayed Search Console data can settle.",
    },
    sources: { firebase, mobileActivation, searchConsole, umami, operations },
    ...(exactPage && { exactPage }),
  };
  const markdown = renderMarkdown(report);
  const outputDir = readArg("--output-dir");

  if (outputDir) {
    const absoluteOutputDir = resolve(outputDir);
    await mkdir(absoluteOutputDir, { recursive: true });
    await Promise.all([
      writeFile(
        join(absoluteOutputDir, "weekly-product-report.md"),
        markdown,
        "utf8",
      ),
      writeFile(
        join(absoluteOutputDir, "weekly-product-report.json"),
        `${JSON.stringify(report, null, 2)}\n`,
        "utf8",
      ),
    ]);
  }

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(markdown);
  }
}

export function reportingWindows(asOf?: string, generatedAt = new Date()) {
  const localDay = reportingDay(generatedAt, reportingTimeZone());
  const reportDate = asOf ?? localDay;
  if (!validDay(reportDate)) throw new Error("Invalid --as-of date.");
  const today = new Date(`${reportDate}T00:00:00.000Z`);

  const daysSinceSaturday = today.getUTCDay() + 1;
  const currentEnd = new Date(today.getTime() - daysSinceSaturday * DAY_MS);
  if (isoDate(currentEnd) >= localDay) throw new Error("The selected reporting week has not ended.");
  const currentStart = new Date(currentEnd.getTime() - 6 * DAY_MS);
  const previousEnd = new Date(currentStart.getTime() - DAY_MS);
  const previousStart = new Date(previousEnd.getTime() - 6 * DAY_MS);

  return {
    current: dateWindow(currentStart, currentEnd),
    previous: dateWindow(previousStart, previousEnd),
  };
}

function dateWindow(start: Date, end: Date): DateWindow {
  return {
    start,
    end,
    startDate: isoDate(start),
    endDate: isoDate(end),
  };
}

function windowJson(window: DateWindow) {
  return { startDate: window.startDate, endDate: window.endDate };
}

export async function loadGoogleAccessToken(): Promise<SourceResult<string>> {
  const supplied = process.env.GOOGLE_ACCESS_TOKEN?.trim();
  if (supplied) return ready(supplied);

  const encodedCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (encodedCredentials) {
    try {
      const credentials = JSON.parse(decodeJsonSecret(encodedCredentials)) as {
        client_email?: string;
        private_key?: string;
        token_uri?: string;
      };
      if (!credentials.client_email || !credentials.private_key) {
        throw new Error(
          "service-account JSON needs client_email and private_key",
        );
      }
      return ready(await exchangeServiceAccountJwt(credentials));
    } catch {
      return failed("Google authentication failed. Check service account configuration and access.");
    }
  }

  if (process.env.CI !== "true") {
    try {
      const { stdout } = await runCommand("gcloud", [
        "auth",
        "application-default",
        "print-access-token",
      ]);
      const token = stdout.trim();
      if (token) return ready(token);
    } catch {
      // Local ADC is a convenience fallback; the pending message below is more actionable.
    }
  }

  return pending(
    "Set GOOGLE_SERVICE_ACCOUNT_JSON (raw or base64 JSON), or GOOGLE_ACCESS_TOKEN for a local run.",
  );
}

async function exchangeServiceAccountJwt(credentials: {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
}) {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri =
    credentials.token_uri || "https://oauth2.googleapis.com/token";
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: credentials.client_email,
      scope: GOOGLE_SCOPES,
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(credentials.private_key!, "base64url")}`;
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const payload = await readJsonResponse(response);
  const token = readString(payload, "access_token");
  if (!token)
    throw new Error(
      `Google token exchange failed: ${apiError(response.status)}`,
    );
  return token;
}

type Coverage = "ready" | "missing" | "error" | "partial";

// A failed acquisition or visitor request must not discard a successful event query.
// Keep the provider response and credentials out of error details in both artifacts.
async function sections<T extends Record<string, Promise<unknown>>>(requests: T) {
  type Data = { [K in keyof T]?: Awaited<T[K]> };
  const data: Data = {};
  const coverage: Record<string, Coverage> = {};
  const coverageReasons: Record<string, string> = {};
  await Promise.all(Object.keys(requests).map(async key => {
    try {
      Object.assign(data, { [key]: await requests[key] });
      coverage[key] = "ready";
    } catch (error) {
      coverage[key] = "error";
      if (error instanceof AnalyticsCoverageError) coverageReasons[key] = error.message;
    }
  }));
  return { data, coverage, coverageReasons };
}

function checkCoverage(coverage: Record<string, Coverage>, name: string, counts: Array<number | null | undefined>) {
  if (coverage[name] === "error") return;
  const valid = counts.filter(value => value != null && Number.isFinite(value)).length;
  if (!valid) coverage[name] = "missing";
  else if (valid !== counts.length) coverage[name] = "partial";
}

function eventIndex<T>(names: string[], rows: T[], key: (row: T) => string) {
  const result = new Map<string, T | null>();
  for (const row of rows) {
    const name = key(row);
    if (names.includes(name)) result.set(name, result.has(name) ? null : row);
  }
  return result;
}

function visitors(payload: unknown) {
  const raw = (payload as {visitors?: unknown} | null)?.visitors;
  return observedCount(typeof raw === "object" && raw ? (raw as {value?: unknown}).value : raw);
}

function analyticsPropertyId() {
  return process.env.GOOGLE_ANALYTICS_PROPERTY_ID?.trim() ||
    process.env.FIREBASE_GA4_PROPERTY_ID?.trim() || "538058487";
}

const activationEvents = [
  "first_open", "first_route_opened_after_welcome", "route_opened",
  "saved_river_toggled", "route_save_added", "directions_opened", "native_alert_create_succeeded",
];

// Filter on first session without requesting individual dates or identifiers.
// Query overall reach separately because a user can upgrade during the week.
export async function loadMobileActivation(token: SourceResult<string>, window: DateWindow) {
  if (token.status !== "ready") return token.status === "error" ? failed(token.error) : pending(token.reason);
  const accessToken = token.value;
  const dates = Array.from({ length: 7 }, (_, day) =>
    isoDate(new Date(window.start.getTime() + day * DAY_MS)).replaceAll("-", ""));
  async function reach(byVersion: boolean) {
    const { rows } = await runAnalyticsReport(accessToken, analyticsPropertyId(), {
      dateRanges: [gaDateRange(window)],
      dimensions: byVersion ? gaDimensions("platform", "appVersion", "eventName") : gaDimensions("eventName"),
      metrics: gaMetrics("eventCount", "totalUsers"),
      dimensionFilter: { andGroup: { expressions: [
        inListFilter("firstSessionDate", dates),
        inListFilter("platform", ["Android", "iOS"]),
        inListFilter("eventName", activationEvents),
      ] } },
      limit: "1000",
    }, verifyEventCounts);
    const seen = new Set<string>();
    return rows.map(({ dimensions: { platform, appVersion, eventName }, metrics }) => {
      const key = JSON.stringify([platform, appVersion, eventName]);
      if (seen.has(key) || !activationEvents.includes(eventName) || (!byVersion && (platform || appVersion)) ||
          (byVersion && (!["Android", "iOS"].includes(platform) || !/^\d+(?:\.\d+){1,3}$/.test(appVersion)))) {
        throw new AnalyticsCoverageError("Unrecognized or duplicate activation row.");
      }
      seen.add(key);
      return { ...(byVersion && { platform, appVersion }), eventName,
        events: observedCount(metrics.eventCount), users: observedCount(metrics.totalUsers) };
    });
  }
  const { data, coverage, coverageReasons } = await sections({ overall: reach(false), byVersion: reach(true) });
  if (data.overall) {
    const rows = data.overall;
    data.overall = activationEvents.map(eventName =>
      rows.find(row => row.eventName === eventName) ?? { eventName, events: null, users: null });
  }
  for (const key of ["overall", "byVersion"] as const) {
    checkCoverage(coverage, key, (data[key] ?? []).flatMap(row => [row.events, row.users]));
  }
  return ready({ ...data, coverage, coverageReasons });
}

export async function loadFirebaseAnalytics(
  token: SourceResult<string>,
  windows: ReturnType<typeof reportingWindows>,
): Promise<SourceResult<unknown>> {
  const propertyId = analyticsPropertyId();
  if (token.status !== "ready") {
    return token.status === "error"
      ? { status: "error", error: token.error }
      : pending(token.reason);
  }

  const analytics = (range: DateWindow, query: Record<string, unknown>) =>
    runAnalyticsReport(token.value, propertyId, {dateRanges: [gaDateRange(range)], ...query});
  const summary = { metrics: gaMetrics("activeUsers", "newUsers", "sessions", "engagedSessions") };
  const { data, coverage, coverageReasons } = await sections({
    current: analytics(windows.current, summary),
    previous: analytics(windows.previous, summary),
    events: runAnalyticsReport(token.value, propertyId, {
      dateRanges: [gaDateRange(windows.current)],
      dimensions: gaDimensions("eventName"),
      metrics: gaMetrics("eventCount", "totalUsers"),
      dimensionFilter: inListFilter("eventName", PRODUCT_EVENTS),
      limit: "100",
    }, verifyEventCounts),
    installs: analytics(windows.current, {
      dimensions: gaDimensions("platform", "operatingSystem"),
      metrics: gaMetrics("eventCount", "totalUsers"),
      dimensionFilter: exactFilter("eventName", "first_open"),
      limit: "20",
    }),
    acquisition: analytics(windows.current, {
      dimensions: gaDimensions("sessionDefaultChannelGroup"),
      metrics: gaMetrics("sessions", "engagedSessions", "keyEvents"),
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: "10",
    }),
    retention: runRetentionReport(token.value, propertyId, windows.previous),
  });
  if (!Object.keys(data).length) {
    const reasons = [...new Set(Object.values(coverageReasons))].sort();
    return failed(["Mobile reporting requests failed.", ...reasons].join(" "));
  }
  const current = data.current?.totals ?? {};
  const previous = data.previous?.totals ?? {};
  const byPlatform = data.installs?.rows ?? [];
  const counts = byPlatform.map(row => observedCount(row.metrics.eventCount));
  const events = Object.fromEntries(Array.from(
    eventIndex(PRODUCT_EVENTS, data.events?.rows ?? [], row => row.dimensions.eventName),
    ([name, row]) => [name, {
      events: observedCount(row?.metrics.eventCount),
      users: observedCount(row?.metrics.totalUsers),
    }],
  ));
  const acquisition = (data.acquisition?.rows ?? []).map(row => ({
    channel: row.dimensions.sessionDefaultChannelGroup,
    sessions: observedCount(row.metrics.sessions),
    engagedSessions: observedCount(row.metrics.engagedSessions),
    engagementRate: divide(row.metrics.engagedSessions, row.metrics.sessions),
    keyEvents: Number.isFinite(row.metrics.keyEvents) ? row.metrics.keyEvents : null,
  }));
  checkCoverage(coverage, "current", Object.values(current));
  checkCoverage(coverage, "previous", Object.values(previous));
  checkCoverage(coverage, "events", PRODUCT_EVENTS.map(name => events[name]?.events));
  checkCoverage(coverage, "installs", counts);
  checkCoverage(coverage, "acquisition", acquisition.map(row => row.sessions));
  checkCoverage(coverage, "retention", [data.retention?.weekOneRate]);
  return ready({
    propertyId, coverage, coverageReasons,
    summary: {
      current, previous,
      activeUsersChangePercent: percentChange(current.activeUsers, previous.activeUsers),
      engagementRate: divide(current.engagedSessions, current.sessions),
    },
    installs: {
      definition: "First opens recorded by Firebase/GA4 are a proxy for installs.",
      total: coverage.installs === "ready" ? observedCount(counts.reduce<number>((sum, n) => sum + n!, 0)) : null,
      byPlatform,
    },
    acquisition,
    productEvents: events,
    corridorReach: {
      hubUsers: events.river_hub_viewed?.users ?? null,
      tripSelectionUsers: events.corridor_trip_selected?.users ?? null,
      routeOpenUsers: events.route_opened?.users ?? null,
    },
    retention: data.retention ? ready(data.retention) : failed(coverageReasons.retention ?? "Cohort request failed."),
  });
}

async function runRetentionReport(
  token: string,
  propertyId: string,
  cohortWindow: DateWindow,
) {
  const report = await runAnalyticsReport(token, propertyId, {
    dimensions: gaDimensions("cohort", "cohortNthWeek"),
    metrics: gaMetrics("cohortActiveUsers", "cohortTotalUsers"),
    cohortSpec: {
      cohorts: [
        {
          name: "previous_week_acquisition",
          dimension: "firstSessionDate",
          dateRange: gaDateRange(cohortWindow),
        },
      ],
      cohortsRange: { granularity: "WEEKLY", startOffset: 0, endOffset: 1 },
    },
  });
  return cohortRetention(report.rows);
}

class AnalyticsCoverageError extends Error {}

function reportingTimeZone() {
  return process.env.METRICS_TIME_ZONE?.trim() || "America/Chicago";
}

// ICU also accepts numeric offsets and ambiguous abbreviations such as CST.
// Accept named IANA zones and their links, then compare identities, not offsets.
function canonicalZone(zone: string) {
  if (!zone || zone !== zone.trim() || /^[+-]/.test(zone)) return null;
  if (/^[a-z]{3}$/i.test(zone) && !/^(CET|EET|EST|GMT|HST|MET|MST|PRC|ROC|ROK|UCT|UTC|WET)$/i.test(zone)) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

function verifyAnalyticsTimeZone(payload: unknown) {
  const property = canonicalZone(readString(readObject(payload, "metadata"), "timeZone"));
  const expected = canonicalZone(reportingTimeZone());
  if (!property || !expected) throw new AnalyticsCoverageError("GA4 time zone missing or invalid.");
  if (property !== expected) throw new AnalyticsCoverageError("GA4 time zone differs from the reporting time zone.");
}

// Product and activation event queries expect the entire result set. Acquisition
// deliberately requests a top ten, so its rowCount may exceed the page size.
function verifyEventCounts(payload: unknown) {
  const sampling = readObject(payload, "metadata").samplingMetadatas;
  if (sampling !== undefined && !Array.isArray(sampling)) {
    throw new AnalyticsCoverageError("GA4 returned invalid sampling metadata for mobile events.");
  }
  if (sampling?.length) {
    throw new AnalyticsCoverageError("GA4 sampled mobile events. Exact counts are unavailable.");
  }
  const total = readObjectField(payload, "rowCount");
  if (total !== undefined && total !== readArray(payload, "rows").length) {
    throw new AnalyticsCoverageError("GA4 returned an incomplete mobile event table.");
  }
}

async function runAnalyticsReport(
  token: string,
  propertyId: string,
  request: Record<string, unknown>,
  verifyCounts?: (payload: unknown) => void,
): Promise<AnalyticsReport> {
  const response = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(request),
    },
  );
  const payload = await readJsonResponse(response);
  if (!response.ok)
    throw new Error(
      `Analytics Data API: ${apiError(response.status)}`,
    );

  verifyAnalyticsTimeZone(payload);
  verifyCounts?.(payload);
  const dimensionHeaders = readArray(payload, "dimensionHeaders").map(
    (value) => readString(value, "name") || "",
  );
  const metricHeaders = readArray(payload, "metricHeaders").map(
    (value) => readString(value, "name") || "",
  );
  const rows = readArray(payload, "rows").map((row) => {
    const dimensionValues = readArray(row, "dimensionValues");
    const metricValues = readArray(row, "metricValues");
    return {
      dimensions: Object.fromEntries(
        dimensionHeaders.map((name, index) => [
          name,
          readString(dimensionValues[index], "value") || "",
        ]),
      ),
      metrics: Object.fromEntries(
        metricHeaders.map((name, index) => [
          name,
          Number(readString(metricValues[index], "value")?.trim() || NaN),
        ]),
      ),
    };
  });
  const totalValues = readArray(
    readArray(payload, "totals")[0],
    "metricValues",
  );
  const totals = Object.fromEntries(
    metricHeaders.map((name, index) => [
      name,
      Number(readString(totalValues[index], "value")?.trim() || NaN),
    ]),
  );
  if (totalValues.length === 0 && dimensionHeaders.length === 0 && rows.length === 1) {
    Object.assign(totals, rows[0].metrics);
  }
  return { rows, totals };
}

export async function loadSearchConsole(
  token: SourceResult<string>,
  windows: ReturnType<typeof reportingWindows>,
): Promise<SourceResult<unknown>> {
  const siteUrl =
    process.env.SEARCH_CONSOLE_SITE_URL?.trim() || "sc-domain:paddletoday.com";
  if (token.status !== "ready") {
    return token.status === "error"
      ? { status: "error", error: token.error }
      : pending(token.reason);
  }

  const { data, coverage } = await sections({
    current: searchConsoleQuery(token.value, siteUrl, windows.current, []),
    previous: searchConsoleQuery(token.value, siteUrl, windows.previous, []),
    queries: searchConsoleQuery(token.value, siteUrl, windows.current, ["query"], 10),
    pages: searchConsoleQuery(token.value, siteUrl, windows.current, ["page"], 10),
  });
  if (!Object.keys(data).length) return failed("Search Console requests failed.");
  const current = data.current?.summary ?? missingSearchMetrics();
  const previous = data.previous?.summary ?? missingSearchMetrics();
  const topQueries = data.queries?.rows ?? [];
  const pageRows = data.pages?.rows ?? [];
  const topPages = pageRows.filter(row => publicPage(row.key));
  const fields = (row: typeof current) => [row.clicks, row.impressions, row.ctr, row.position];
  checkCoverage(coverage, "current", fields(current));
  checkCoverage(coverage, "previous", fields(previous));
  checkCoverage(coverage, "queries", topQueries.flatMap(fields));
  checkCoverage(coverage, "pages", pageRows.flatMap(row => publicPage(row.key) ? fields(row) : [null]));
  return ready({
    siteUrl, coverage,
    summary: {
      current, previous,
      clicksChangePercent: percentChange(current.clicks, previous.clicks),
      impressionsChangePercent: percentChange(current.impressions, previous.impressions),
    },
    topQueries, topPages,
    caveat: "Search Console returns top rows and may omit anonymized or low-volume queries.",
  });
}

// Private links can carry a trip ID in the query and an invitation in the
// fragment. Do not send either to Google, even when a page query is manual.
const siteOrigin = "https://paddletoday.com";
function publicPage(value: string) {
  try {
    const url = new URL(value);
    if (url.origin !== siteOrigin || (value !== siteOrigin && value !== siteOrigin + url.pathname)) return false;
    const path = decodeURIComponent(url.pathname);
    return !/[?#%\\]/.test(path) && !/^\/+(account|trips|favorites|share\/+trip)(?:\.html)?(?:\/|$)/i.test(path);
  } catch {
    return false;
  }
}

function requirePublicPage(value: string) {
  if (!publicPage(value)) throw new Error("Use a public PaddleToday page URL without credentials, query parameters or fragments.");
}

function referrerHost(value: string) {
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    return ["https:", "http:"].includes(url.protocol) ? url.hostname : "";
  } catch {
    return "";
  }
}

function validDay(value: string) {
  const day = new Date(value + "T00:00:00Z");
  return Number.isFinite(day.getTime()) && isoDate(day) === value;
}

export async function measureExactPage(token: string, pageUrl: string, startDate: string, endDate: string) {
  const siteUrl = process.env.SEARCH_CONSOLE_SITE_URL?.trim() || "sc-domain:paddletoday.com";
  requirePublicPage(pageUrl);
  const [performance, inspection] = await Promise.allSettled([
    searchConsoleQuery(token, siteUrl, { startDate, endDate }, ["page"], 1, pageUrl),
    inspectIndexedPage(token, siteUrl, pageUrl),
  ]);
  return {
    pageUrl, startDate, endDate,
    performance: performance.status === "fulfilled"
      ? ready(performance.value.rows.find(row => row.key === pageUrl) ?? null)
      : failed("Search Console page query failed."),
    inspection: inspection.status === "fulfilled" ? ready(inspection.value) : failed("Search Console page inspection failed."),
  };
}

async function inspectIndexedPage(token: string, siteUrl: string, pageUrl: string) {
  const response = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ inspectionUrl: pageUrl, siteUrl }),
  });
  const payload = await readJsonResponse(response);
  if (!response.ok) throw new Error(apiError(response.status));
  const status = readObject(readObject(payload, "inspectionResult"), "indexStatusResult");
  return {
    lastCrawlTime: readString(status, "lastCrawlTime") || null,
    googleCanonical: readString(status, "googleCanonical") || null,
    coverageState: readString(status, "coverageState") || null,
  };
}

async function searchConsoleQuery(
  token: string,
  siteUrl: string,
  window: Pick<DateWindow, "startDate" | "endDate">,
  dimensions: string[],
  rowLimit = 1,
  pageUrl?: string,
) {
  const response = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        startDate: window.startDate,
        endDate: window.endDate,
        dimensions,
        rowLimit,
        dataState: "final",
        ...(pageUrl && { dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: pageUrl }] }] }),
      }),
    },
  );
  const payload = await readJsonResponse(response);
  if (!response.ok)
    throw new Error(
      `Search Console API: ${apiError(response.status)}`,
    );
  const rows = readArray(payload, "rows").map((row) => ({
    key: readArray(row, "keys").map(String).join(" / ") || "(all)",
    clicks: observedCount(readObjectField(row, "clicks")),
    impressions: observedCount(readObjectField(row, "impressions")),
    ctr: searchDecimal(row, "ctr", 1),
    position: searchDecimal(row, "position"),
  }));
  // Empty or ambiguous totals cannot establish an observed zero.
  return { summary: rows.length === 1 ? rows[0] : missingSearchMetrics(), rows };
}

export async function loadUmami(
  windows: ReturnType<typeof reportingWindows>,
): Promise<SourceResult<unknown>> {
  const apiKey = process.env.UMAMI_API_KEY?.trim();
  const websiteId =
    process.env.UMAMI_WEBSITE_ID?.trim() ||
    process.env.PUBLIC_UMAMI_WEBSITE_ID?.trim() ||
    "ce97ebc3-44ba-4c12-898e-666c904bc6b6";
  if (!apiKey) {
    return {
      status: "manual",
      reason:
        "Tracking is enabled, but the current Umami plan does not provide an API key. Review web behavior in the Umami dashboard.",
      value: { websiteId },
    };
  }

  const baseUrl = (process.env.UMAMI_API_URL?.trim() || "https://cloud.umami.is/api").replace(/\/$/, "");
  const headers = { "x-umami-api-key": apiKey };
  const metrics = (type: string) => umamiGet(baseUrl, headers, websiteId, "metrics", windows.current, { type });
  const { data, coverage } = await sections({
    current: umamiGet(baseUrl, headers, websiteId, "stats", windows.current),
    previous: umamiGet(baseUrl, headers, websiteId, "stats", windows.previous),
    referrers: metrics("referrer"),
    paths: metrics("path"),
    events: metrics("event"),
  });
  if (!Object.keys(data).length) return failed("Web reporting requests failed.");
  const eventMap = eventIndex(WEB_CONVERSIONS, metricItems(data.events), item => item.name);
  const current = { visitors: visitors(data.current) };
  const previous = { visitors: visitors(data.previous) };
  const referrers = metricItems(data.referrers).slice(0, 10).map(row => ({ ...row, name: referrerHost(row.name) }));
  const acquisition = referrers.filter(row => row.name);
  const paths = metricItems(data.paths).slice(0, 10);
  const isPublic = (path: string) => path.startsWith("/") && publicPage(siteOrigin + path);
  const topLandingPaths = paths.filter(row => isPublic(row.name));
  checkCoverage(coverage, "current", [current.visitors]);
  checkCoverage(coverage, "previous", [previous.visitors]);
  checkCoverage(coverage, "events", WEB_CONVERSIONS.map(name => eventMap.get(name)?.value));
  checkCoverage(coverage, "referrers", referrers.map(row => row.name ? row.value : null));
  checkCoverage(coverage, "paths", paths.map(row => isPublic(row.name) ? row.value : null));
  return ready({
    websiteId, coverage,
    summary: { current, previous, visitorsChangePercent: percentChange(current.visitors, previous.visitors) },
    acquisition, topLandingPaths,
    conversions: WEB_CONVERSIONS.map(name => ({ name, events: eventMap.get(name)?.value ?? null })),
    corridorReach: {
      hubViews: eventMap.get("river_hub_viewed")?.value ?? null,
      tripSelections: eventMap.get("corridor_trip_selected")?.value ?? null,
    },
  });
}

async function umamiGet(
  baseUrl: string,
  headers: Record<string, string>,
  websiteId: string,
  endpoint: string,
  window: DateWindow,
  extra: Record<string, string> = {},
) {
  const timezone = reportingTimeZone();
  const startAt = tripLocalEpoch(window.startDate, "00:00", timezone);
  const nextDate = isoDate(new Date(window.end.getTime() + DAY_MS));
  const nextStart = tripLocalEpoch(nextDate, "00:00", timezone);
  if (startAt === null || nextStart === null) throw new Error("Invalid local reporting window");
  const query = new URLSearchParams({
    startAt: String(startAt),
    endAt: String(nextStart - 1),
    timezone,
    ...extra,
  });
  const response = await fetch(
    `${baseUrl}/websites/${encodeURIComponent(websiteId)}/${endpoint}?${query}`,
    { headers },
  );
  const payload = await readJsonResponse(response);
  if (!response.ok)
    throw new Error(`Umami API: ${apiError(response.status)}`);
  return payload;
}

export function weeklyOperations(stdout: string) {
  const report = JSON.parse(stdout);
  // A successful rolling week can still contain two failed optional queries.
  // Also defend against older daily reports containing raw diagnostics.
  const cloud = report.cloudflare?.ok === true ? report.cloudflare.value : undefined;
  if (cloud?.last30d && cloud.last30d.ok !== true) {
    cloud.last30d = { ok: false, error: "unavailable" };
  }
  if (cloud?.trend?.previous7d && cloud.trend.previous7d.ok !== true) {
    cloud.trend.previous7d = { ok: false, error: "unavailable" };
    cloud.trend.visits7dVsPrevious7d = null;
  }
  const cost = report.azureCost?.value;
  if (report.azureCost?.ok === true && !validCost(cost?.cost, cost?.currency)) {
    report.azureCost = { ok: false, error: "unavailable" };
  }
  for (const [field, kind] of [["cloudflare", "Cloudflare"], ["azureCost", "Azure"], ["paddleToday", "storage"]] as const) {
    const metric = report[field];
    if (metric && metric.ok !== true) {
      report[field] = { ok: false, error: operationMetricMessage(kind, readString(metric, "error")) };
    }
  }
  return ready(report);
}

async function loadOperations(): Promise<SourceResult<unknown>> {
  try {
    const tsxCli = resolve("node_modules", "tsx", "dist", "cli.mjs");
    const { stdout } = await execFileAsync(
      process.execPath,
      [tsxCli, "scripts/daily-site-metrics.ts", "--json"],
      {
        cwd: process.cwd(),
        maxBuffer: 10 * 1024 * 1024,
      },
    );
    return weeklyOperations(stdout);
  } catch {
    return failed("Operations report unavailable.");
  }
}

export function renderMarkdown(report: {
  schemaVersion?: number;
  generatedAt: string;
  period: {
    current: { startDate: string; endDate: string };
    previous: { startDate: string; endDate: string };
    timezone?: string;
    note: string;
  };
  sources: Record<string, SourceResult<any>>;
}) {
  const { firebase, searchConsole, umami, operations } = report.sources;
  function eventData(source: SourceResult<any>) {
    return source.status === "ready" && eventCoverage(report.schemaVersion, source.value.coverage).usable
      ? source.value : undefined;
  }
  const mobile = eventData(firebase);
  const web = eventData(umami);
  const lines = [
    "# PaddleToday weekly product report",
    "",
    `**Period:** ${report.period.current.startDate} through ${report.period.current.endDate} (previous: ${report.period.previous.startDate} through ${report.period.previous.endDate})`,
    "",
    ...(report.period.timezone ? [`**Product analytics time zone:** ${report.period.timezone}`, ""] : []),
    report.period.note,
    "",
    "## Decision summary",
    "",
  ];

  if (firebase.status === "ready") {
    const value = firebase.value;
    const retentionSummary =
      value.retention.status === "ready"
        ? `${percent(value.retention.value.weekOneRate)} week-1 retention`
        : `week-1 retention ${sourceMessage(value.retention)}`;
    lines.push(
      `- Mobile: ${integer(value.summary.current.activeUsers)} active users (${signedPercent(value.summary.activeUsersChangePercent)} WoW), ${integer(value.installs.total)} first opens, ${percent(value.summary.engagementRate)} engagement rate, ${retentionSummary}.`,
      `- Independent mobile audiences include ${integer(mobile?.corridorReach.hubUsers)} hub viewers, ${integer(mobile?.corridorReach.tripSelectionUsers)} trip selectors and ${integer(mobile?.corridorReach.routeOpenUsers)} route-detail viewers.`,
    );
  } else {
    lines.push(
      `- Mobile acquisition, installs, corridor reach, and retention: ${sourceMessage(firebase)}`,
    );
  }
  if (searchConsole.status === "ready") {
    const value = searchConsole.value;
    lines.push(
      `- Organic search: ${integer(value.summary.current.clicks)} clicks (${signedPercent(value.summary.clicksChangePercent)} WoW), ${integer(value.summary.current.impressions)} impressions, ${percent(value.summary.current.ctr)} CTR.`,
    );
  } else {
    lines.push(`- Organic search quality: ${sourceMessage(searchConsole)}`);
  }
  if (umami.status === "ready") {
    const value = umami.value;
    lines.push(
      `- Web recorded ${integer(value.summary.current.visitors)} visitors (${signedPercent(value.summary.visitorsChangePercent)} WoW), ${integer(web?.corridorReach.hubViews)} hub views and ${integer(web?.corridorReach.tripSelections)} trip selections.`,
    );
  } else {
    lines.push(`- Web product analytics: ${sourceMessage(umami)}`);
  }

  const activation = report.sources.mobileActivation;
  if (activation?.status === "ready") {
    const { overall = [], byVersion = [] } = activation.value;
    lines.push("", "## Same-week activity for new mobile users", "",
      "First sessions and actions must both fall in the reporting week. People can appear in multiple rows or versions. A dash or missing version row means the count is unknown.",
      "", "The welcome event tracks the guest path and can include a river hub. Use route_opened for route details across sign-in paths. Save toggles include removals. Only route_save_added confirms a new save.", "");
    if (overall.length || byVersion.length) {
      lines.push("| App | Event | Events | Users |", "| --- | --- | ---: | ---: |");
      for (const row of [...overall, ...byVersion]) {
        const app = row.platform ? `${row.platform} ${row.appVersion}` : "All versions";
        lines.push(`| ${escapeCell(app)} | ${escapeCell(row.eventName)} | ${integer(row.events)} | ${integer(row.users)} |`);
      }
    } else lines.push("No verified activation rows. See Data readiness.");
  }

  lines.push("", "## Acquisition quality", "");
  if (searchConsole.status === "ready") {
    lines.push(
      "| Search query | Clicks | Impressions | CTR | Position |",
      "| --- | ---: | ---: | ---: | ---: |",
    );
    for (const row of searchConsole.value.topQueries) {
      lines.push(
        `| ${escapeCell(row.key)} | ${integer(row.clicks)} | ${integer(row.impressions)} | ${percent(row.ctr)} | ${decimal(row.position)} |`,
      );
    }
    lines.push("");
  }
  if (firebase.status === "ready") {
    lines.push(
      "| Mobile channel | Sessions | Engagement | Key events |",
      "| --- | ---: | ---: | ---: |",
    );
    for (const row of firebase.value.acquisition) {
      lines.push(
        `| ${escapeCell(row.channel)} | ${integer(row.sessions)} | ${percent(row.engagementRate)} | ${integer(row.keyEvents)} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Product and retention", "");
  if (firebase.status === "ready") {
    const value = firebase.value;
    lines.push(
      `- Installs proxy: **${integer(value.installs.total)}** first opens.`,
    );
    if (value.retention.status === "ready") {
      lines.push(
        `- Week-1 retention: **${percent(value.retention.value.weekOneRate)}** (${integer(value.retention.value.retainedUsers)} of ${integer(value.retention.value.acquiredUsers)} acquired users active).`,
      );
    } else {
      lines.push(`- Week-1 retention: ${sourceMessage(value.retention)}.`);
    }
    lines.push(
      "Event audiences overlap. Counts do not establish an ordered conversion rate.",
      "",
      "| Mobile event | Events | Users |",
      "| --- | ---: | ---: |",
    );
    for (const name of PRODUCT_EVENTS) {
      const metric = mobile?.productEvents[name];
      lines.push(
        `| ${name} | ${integer(metric?.events)} | ${integer(metric?.users)} |`,
      );
    }
    lines.push("");
  } else {
    lines.push(`${sourceMessage(firebase)}`, "");
  }

  lines.push(...decisionTable(mobile?.productEvents, web?.conversions));
  lines.push("## Operations and cost", "");
  if (operations.status === "ready") {
    const value = operations.value;
    if (value.cloudflare?.ok) {
      lines.push(
        `- Cloudflare: ${integer(value.cloudflare.value.last7d.visits)} visits and ${integer(value.cloudflare.value.last7d.requests)} requests in the rolling last 7 days.`,
      );
    } else {
      lines.push(
        `- Cloudflare: ${operationMetricMessage("Cloudflare", value.cloudflare?.error)}`,
      );
    }
    if (value.azureCost?.ok) {
      lines.push(
        `- Azure: ${currency(value.azureCost.value.cost, value.azureCost.value.currency)} month-to-date.`,
      );
    } else {
      lines.push(
        `- Azure cost: ${operationMetricMessage("Azure", value.azureCost?.error)}`,
      );
    }
    if (value.paddleToday?.ok) {
      lines.push(
        `- Product operations: ${integer(value.paddleToday.value.alerts.createdLast7d)} new alerts and ${integer(value.paddleToday.value.routeRequests.createdLast7d)} route requests in the rolling last 7 days.`,
      );
    } else {
      lines.push(
        `- Alerts and requests: ${operationMetricMessage("storage", value.paddleToday?.error)}`,
      );
    }
  } else {
    lines.push(sourceMessage(operations));
  }

  lines.push(
    "",
    "## Data readiness",
    "",
    "| Source | Status |",
    "| --- | --- |",
  );
  for (const [name, source] of Object.entries(report.sources)) {
    const gaps: string[] = [];
    if (source.status === "ready") {
      const { coverage, coverageReasons } = source.value;
      const sections = coverage && typeof coverage === "object" && !Array.isArray(coverage) ? { ...coverage } : {};
      if (name === "firebase" || name === "umami") {
        sections.events = eventCoverage(report.schemaVersion, coverage).state;
      }
      for (const [section, state] of Object.entries(sections)) {
        if (state === "ready") continue;
        const reason = state === "error" ? coverageReasons?.[section] : undefined;
        gaps.push([section, state, reason].filter(Boolean).join(" "));
      }
    }
    const status =
      name === "operations"
        ? operationsReadiness(source)
        : source.status === "ready"
          ? gaps.length ? "Partial — " + gaps.join(", ") : "Ready"
          : sourceMessage(source);
    lines.push(`| ${name} | ${escapeCell(status)} |`);
  }
  lines.push("", `Generated ${report.generatedAt}.`, "");
  return lines.join("\n");
}

function metricItems(payload: unknown): MetricItem[] {
  const raw = Array.isArray(payload) ? payload : readArray(payload, "data");
  return raw.map((item) => ({
    name:
      readString(item, "x") ||
      readString(item, "name") ||
      readString(item, "value") ||
      "(unknown)",
    value: providerCount(item),
  }));
}

function sourceMessage(source: SourceResult<unknown>) {
  if (source.status === "manual") return `manual review — ${source.reason}`;
  if (source.status === "pending") return `pending setup — ${source.reason}`;
  if (source.status === "error") return `unavailable — ${source.error}`;
  return "ready";
}

function operationMetricMessage(
  kind: "Cloudflare" | "Azure" | "storage",
  error?: string,
) {
  if (!error) return "unavailable";
  if (
    kind === "Cloudflare" &&
    error.includes("CLOUDFLARE_API_TOKEN") &&
    error.includes("CLOUDFLARE_ZONE_ID")
  ) {
    return "pending setup — add the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID GitHub secrets";
  }
  if (
    kind === "Azure" &&
    (error.includes("az login") ||
      error.includes("AZURE_CREDENTIALS") ||
      error.includes("ENOENT"))
  ) {
    return "pending setup — add the AZURE_CREDENTIALS GitHub secret";
  }
  if (
    kind === "storage" &&
    error.includes("Missing production storage settings")
  ) {
    return "Missing production storage settings. Check the alerts and route requests storage configuration.";
  }
  return "unavailable";
}

function operationsReadiness(source: SourceResult<any>) {
  if (source.status !== "ready") return sourceMessage(source);
  const metrics = [
    ["Cloudflare", source.value.cloudflare] as const,
    ["Azure", source.value.azureCost] as const,
    ["storage", source.value.paddleToday] as const,
  ];
  const readyCount = metrics.filter(([, metric]) => metric?.ok).length;
  const unavailable: string[] = metrics
    .filter(([, metric]) => !metric?.ok)
    .map(([kind, metric]) => operationMetricMessage(kind, metric?.error));
  const traffic = source.value.cloudflare?.ok ? source.value.cloudflare.value : undefined;
  if (traffic?.trend?.previous7d?.ok === false) unavailable.push("previous 7 days of traffic unavailable");
  if (traffic?.last30d?.ok === false) unavailable.push("30 days of traffic unavailable");
  if (!unavailable.length) return "Ready";
  return `${readyCount > 0 ? "Partial" : "Pending setup"} — ${unavailable.join("; ")}`;
}

function ready<T>(value: T): SourceResult<T> {
  return { status: "ready", value };
}

function pending<T = never>(reason: string): SourceResult<T> {
  return { status: "pending", reason };
}

// Only supply a fixed diagnostic. Exceptions can include private JSON and response bodies.
function failed<T = never>(error: string): SourceResult<T> {
  return { status: "error", error };
}

function gaDateRange(window: DateWindow) {
  return { startDate: window.startDate, endDate: window.endDate };
}

function gaMetrics(...names: string[]) {
  return names.map((name) => ({ name }));
}

function gaDimensions(...names: string[]) {
  return names.map((name) => ({ name }));
}

function exactFilter(fieldName: string, value: string) {
  return { filter: { fieldName, stringFilter: { matchType: "EXACT", value } } };
}

function inListFilter(fieldName: string, values: string[]) {
  return {
    filter: { fieldName, inListFilter: { values, caseSensitive: true } },
  };
}

function percentChange(current?: number | null, previous?: number | null) {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function divide(numerator?: number, denominator?: number) {
  if (numerator == null || denominator == null || !Number.isFinite(numerator) || !Number.isFinite(denominator)
    || numerator < 0 || denominator <= 0 || numerator > denominator) return null;
  return numerator / denominator;
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function decodeJsonSecret(value: string) {
  if (value.startsWith("{")) return value;
  return Buffer.from(value, "base64").toString("utf8");
}

function base64Url(value: string) {
  return Buffer.from(value).toString("base64url");
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      `HTTP ${response.status} returned non-JSON`,
    );
  }
}

function apiError(status: number) {
  return `HTTP ${status}`;
}

function readObject(value: unknown, key: string): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  const nested = (value as Record<string, unknown>)[key];
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? (nested as Record<string, unknown>)
    : {};
}

function readArray(value: unknown, key: string): unknown[] {
  if (!value || typeof value !== "object") return [];
  const nested = (value as Record<string, unknown>)[key];
  return Array.isArray(nested) ? nested : [];
}

function readString(value: unknown, key: string) {
  if (!value || typeof value !== "object") return "";
  const nested = (value as Record<string, unknown>)[key];
  return typeof nested === "string" ? nested : "";
}

function missingSearchMetrics() {
  return { key: "(all)", clicks: null, impressions: null, ctr: null, position: null };
}

function readObjectField(row: unknown, key: string): unknown {
  return row && typeof row === "object" ? (row as Record<string, unknown>)[key] : undefined;
}

function searchDecimal(row: unknown, key: string, max = Infinity) {
  const value = readObjectField(row, key);
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? value : null;
}

function integer(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    Number(value ?? 0),
  );
}

function decimal(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(
    Number(value ?? 0),
  );
}

function percent(value: number | null) {
  return value === null || !Number.isFinite(value)
    ? "n/a"
    : `${(value * 100).toFixed(1)}%`;
}

function signedPercent(value: number | null) {
  return value === null || !Number.isFinite(value)
    ? "n/a"
    : `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function currency(value: number, code: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code || "USD",
  }).format(value);
}

function escapeCell(value: unknown) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

async function runCommand(command: string, args: string[]) {
  if (process.platform === "win32") {
    return execFileAsync("cmd.exe", [
      "/d",
      "/c",
      [command, ...args].map(quoteCmdArg).join(" "),
    ]);
  }
  return execFileAsync(command, args);
}

function quoteCmdArg(value: string) {
  return /^[a-zA-Z0-9_./:=@?\\-]+$/.test(value)
    ? value
    : `"${value.replace(/(["^&|<>])/g, "^$1")}"`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
});
