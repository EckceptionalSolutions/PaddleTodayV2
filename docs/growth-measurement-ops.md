# Growth Measurement Operations

Use this runbook to answer where Paddle Today traffic comes from, which pages create organic entry points, and which visitors convert into route requests, saves, alerts, shares, app downloads, or mobile installs. The automated report is the primary weekly review surface; provider dashboards remain useful for investigation.

## Production Setup

### Google Search Console

1. Add a `Domain` property for `paddletoday.com` in Google Search Console.
2. Verify with the DNS TXT record at the DNS provider for `paddletoday.com`.
3. Confirm both `https://paddletoday.com/` and any `www` redirect resolve cleanly.
4. Review `Pages`, `Search results`, and `Links` weekly.

### Sitemap

Astro generates the sitemap through `@astrojs/sitemap` in `astro.config.mjs`.

Production sitemap:

```text
https://paddletoday.com/sitemap-index.xml
```

Submit that URL in Search Console after deployment. The sitemap excludes admin and alert-unsubscribe pages.

### Umami Cloud Web Analytics

Umami Cloud tracking is enabled with the public PaddleToday website ID:

```html
<script
  defer
  src="https://cloud.umami.is/script.js"
  data-website-id="ce97ebc3-44ba-4c12-898e-666c904bc6b6"
  data-auto-track="false"
  data-exclude-search="true"
  data-exclude-hash="true"
  data-before-send="paddleTelemetry"
  referrerpolicy="no-referrer"
></script>
```

`src/layouts/BaseLayout.astro` uses that public ID by default. `PUBLIC_UMAMI_WEBSITE_ID` can override it for another environment, and `PUBLIC_UMAMI_SCRIPT_SRC` can override the script URL for a custom or self-hosted installation:

```sh
PUBLIC_UMAMI_WEBSITE_ID=another-website-id
PUBLIC_UMAMI_SCRIPT_SRC=https://cloud.umami.is/script.js
```

An Umami API key is not available on the current plan. Tracking and the Umami dashboard still work, but the automated weekly report marks Umami as a manual-review source. Do not upgrade solely for reporting: Search Console supplies automated web acquisition quality, Cloudflare supplies validated traffic volume, and Firebase/GA4 supplies automated native product behavior.

### AI referrals

In Umami, filter Events to **AI referral** and group by the `ai_source` event property. Filter to a provider and review paths to see the public landing pages. The event uses `platform=web`. Count the events once, separately from ordinary page views.

- `ai_signal=utm` means a single `utm_source` matched a recognized assistant name or domain. A copied link can retain this tag.
- `ai_signal=referrer` means the link had no source tag and the browser supplied an exact recognized HTTPS host. An unknown or repeated source tag suppresses this fallback.

The source labels are `chatgpt`, `claude`, `perplexity`, `gemini`, `copilot` and `grok`. Generic search domains, route cards and user shares are excluded. The event carries no raw query, referrer or fragment. Attribution ends on the landing page and skips recognized reloads and history traversals. These counts measure observed arrivals. They cannot establish unique visitors, citations or the original prompts. A missing signal or blocked tracker can hide visits.

### Shared route links

For each complete week, filter Umami events by `share_source=share_card`. Count **Route view** for arrivals, **Toggle favorite** with `label=save` for saves, **Open route directions** for directions clicks and **Export GPX** for download clicks. Report event counts. Reloads can repeat views, and a person can take several actions. Leave missing data unknown.

The flag applies to the landing page when the link contains exactly one `utm_source=share_card` and one `utm_medium=user_share`. It expires when the visitor leaves that page. Directions retain the generic `/rivers/` path. Review partner cards separately using the fields below.

### Partner Route-Card Pilot

Assign one stable public tag per partner website, such as `riverbend-campground`. Enter it in the visible **Partner tag** field at `/embed/`; the copied iframe carries it. Avoid personal names, email addresses, and private identifiers. The builder shows the normalized tag before copying. Keep tags stable throughout the pilot and compare the same date range for all three partners.

Both **Plan this paddle** and the Paddle Today brand link carry `utm_campaign=route-embed`, `utm_medium=referral`, `utm_source=<partner>`, and `utm_content=<card-route-slug>`. Builder preview links use a separate `route-embed-preview` campaign and do not create partner-referral events. Untagged cards are recorded as `embed_partner=unattributed`; do not treat that bucket as a named partner.

The embedded card and height adapter do not load analytics. Once someone opens a public Paddle Today page from a tagged card, the existing Umami tracker records **Route card referral**. Its properties are:

| Property | Meaning |
| --- | --- |
| `embed_partner` | Public partner tag, or `unattributed` |
| `embed_route` | Route displayed in the original card |
| `embed_entry` | `route` for the planning link; `brand` for the brand link |
| `embed_campaign` | `route-embed` |

The same fields accompany existing public-site action events for up to 30 minutes from entry, in the current tab. On a later route page, `route` describes the current route while `embed_route` retains the original card route. A new tagged partner entry replaces the old attribution; another UTM campaign, an external untagged entry, or expiry clears it. Private pages do not initialize analytics or referral storage. Blocked session storage still permits direct-landing attribution; it prevents carrying the tag to the next page.

Review results in the existing Umami dashboard; no new paid integration is needed:

1. Select Paddle Today and a common pilot date range. In **Events**, choose **Route card referral** and inspect **Properties → embed_partner**. This is the partner arrival breakdown. Use `embed_route` and `embed_entry` to distinguish routes and entry links.
2. Review **Toggle favorite** with `label=save`, **Open route directions**, **Export GPX**, and **Open app download**. Group/filter each by `embed_partner` to see which partners produce useful planning actions. Exclude `label=unsave` from saves.
3. Use the **UTM** view with Campaign `route-embed` and Source equal to a partner tag to cross-check landing-page traffic. For actions after internal navigation, use the event properties above because the UTM query may no longer be in the address bar.
4. Keep a weekly table of partner tag, referral arrivals, saves, directions, GPX exports, and app-link opens. Record partner placement dates and downtime so partial weeks are not compared as equal exposure. If API access becomes available, `npm run metrics:weekly` includes the overall **Route card referral** count; the current plan still requires dashboard review for partner breakdowns.

These are observed event counts, not unique paddlers, bookings, completed trips, or proof of repeat use. Reloading a tagged landing can record another arrival, and one arrival can create multiple actions. Do not call action-count/arrival ratios user conversion rates. No iframe-impression event is collected, so this does not measure click-through rate. Analytics blockers and failed tracking requests can undercount. Tags are public attribution hints, not authenticated proof that a partner sent a visit. Judge the pilot by actual referrals and useful actions; ask partners separately about repeat use before adding features or expanding distribution.

Umami documents the [UTM view](https://docs.umami.is/docs/utm), [event properties](https://docs.umami.is/docs/event-data), and [property filters](https://docs.umami.is/docs/filters).

### Count referred sessions separately from event totals

Use [referralSessionCounts](../scripts/lib/referral-sessions.ts) only inside an approved measurement environment, or with controlled browser fixtures. Inputs are the exact partner and route pairs under review and a complete, nonoverlapping set of independently grouped sessions for one population. A public tag alone cannot verify external traffic. The weekly event totals do not contain these groups. Leave external sessions and conversions unknown if this coverage is unavailable.

- Exclude staff, bots and tests from external counts. Supply each session once, with events in occurrence order and elapsed milliseconds from the session start. Preserve the original order for ties. If the source only provides arrival order at the server and it could differ, mark the batch incomplete.
- Project only **Route card referral** and **Toggle favorite** with their campaign, partner, source route, entry, current route and label fields. Keep unmatched referrals in sequence to end prior attribution. Never transfer raw analytics, URLs, identifiers, absolute times or user records to a report.
- Count one referred session when an approved pair arrives. Credit at most one successful save per session, only on the source route with matching tags before the 30-minute window ends. A new referral replaces the previous one. Reloads, removals, restores, anonymous outcomes, directions and saves on comparison pages cannot add conversions. A save followed by removal still records the initial action. This does not measure continued ownership.
- Report the two population totals separately. A complete empty population yields zero. Missing coverage, unknown audience, mixed test and external sessions, or reversed time yields unknown. Exclude the whole referred session from organic controls. Do not infer a referred 28-day return from the global return event.

For local verification run `node node_modules/vitest/vitest.mjs run scripts/lib/referral-sessions.test.ts`. After building, run `node node_modules/@playwright/test/cli.js test tests/visual/referral-validation.spec.ts` with a loopback PADDLETODAY_BASE_URL. The spec serves the local build and intercepts the tracker and validation calls. It checks browser dispatch order, which cannot guarantee network delivery order. To roll back, revert the event queue change and withhold session estimates until ordering and coverage are reverified.

### Cloudflare Traffic Summary

Cloudflare is edge and operational traffic measurement, not product analytics. Use it to validate request volume, visits, transfer, regional spikes, bot pressure, and API/error changes.

Required local env vars:

```sh
CLOUDFLARE_API_TOKEN=...
CLOUDFLARE_ZONE_ID=...
```

Optional:

```sh
CLOUDFLARE_LOOKBACK_HOURS=24
```

Run:

```sh
npm run cloudflare:traffic
```

See `docs/cloudflare-traffic-ops.md` for details.

### Firebase And Mobile Analytics

Web uses Umami Cloud for page and conversion events. Native mobile uses Firebase Analytics and Crashlytics through `apps/mobile/src/lib/observability.ts`.

Firebase is enabled only for preview and production native builds when the native config files exist:

- `apps/mobile/firebase/GoogleService-Info.plist`
- `apps/mobile/firebase/google-services.json`

Use Firebase for app opens, route opens, saves, directions, reports, alerts, support links, and crash-free sessions. Use Umami for web acquisition, landing pages, guide clicks, route-detail entry points, and web conversions. Use Cloudflare to cross-check total edge traffic and API health.

The weekly report treats Firebase/GA4 `first_open` as the install proxy. It is available from the same Analytics Data API as the other mobile metrics and avoids separate App Store Connect and Google Play reporting credentials. It measures first app opens observed by analytics, not store-page downloads.

#### Native feedback

Compare Firebase users at each stage for the same app version and date range. Filter to production builds. Use the event-scoped parameter `feedback_entry` to distinguish `today`, `more`, `automatic_today` and `automatic_more`. Register that parameter as an event-scoped custom dimension for breakdowns in GA4 Explorations.

| Event | When counted |
|---|---|
| `app_feedback_entry_shown` | At least half of a manual entry is visible, once per focused visit. Activating the control also counts if the scroll event has yet to arrive. |
| `app_feedback_prompt_shown` | The automatic choice prompt appears. Use this as the first stage for automatic entries. |
| `app_feedback_opened` | The private form opens, once per presentation. |
| `app_feedback_form_started` | The user enters the first nonblank message text in that presentation. |
| `app_feedback_submitted` | The API confirms storage. |
| `app_feedback_dismissed` | The sheet closes without a confirmed submission, including dismissing the automatic choice prompt. |

Use users for conversion rates because a person can open the form several times per visit. Earlier versions counted manual taps as opens and feedback choice taps as starts. Keep those versions separate. The only feedback event parameter sent by the app is the fixed entry label. Message text and optional contact information go to the feedback API alone.

## Web Event Registry

All web analytics properties must avoid private user-entered text, email addresses, exact location coordinates, photo filenames, photo metadata, report contents, and notes.

Common safe properties:

- `path`
- `route`
- `river`
- `state`
- `region`
- `source_page`
- `guide`
- `label`
- `platform`
- `href`
- `embed_campaign`, `embed_partner`, `embed_route`, and `embed_entry` during an active partner attribution window

| Event                     | Trigger                                                  | Required properties                                          | Optional properties                                            | Expected page context            |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- | -------------------------------- |
| `Route card referral`     | Public page opens from a valid tagged route-card campaign | `path`, `embed_campaign`, `embed_partner`, `embed_route`, `embed_entry` | `route`, `river`, `state`, `region` on route landings | Public route or home page |
| `Route view`              | Route detail script initializes                          | `path`, `route`, `river`, `state`, `region`                  | none                                                           | Route detail page                |
| `Share route`             | X, Facebook, or copy route action click                  | `path`, `route`, `river`, `state`, `region`, `label`         | `href`                                                         | Route detail page                |
| `Toggle favorite`         | Save/unsave route button succeeds locally                | `path`, `route`, `river`, `state`, `region`, `label`         | none                                                           | Route cards and route detail     |
| `Submit route alert`      | Alert API accepts the alert request                      | `path`, `route`, `river`, `state`, `region`, `threshold`     | `label` for created/duplicate                                  | Route detail page                |
| `Submit route request`    | Route request API stores the request                     | `path`, `state`, `label`                                     | none                                                           | Request route page               |
| `Submit condition report` | Route contribution API stores the report                 | `path`, `route`, `river`, `state`, `region`, `label`         | none                                                           | Route detail contribution panel  |
| `Submit route photos`     | Route contribution API stores photo submission           | `path`, `route`, `river`, `state`, `region`, `label`         | `photo_count`                                                  | Route detail contribution panel  |
| `View app download`       | Mobile web app prompt becomes visible                    | `path`, `platform`                                           | none                                                           | Any non-excluded mobile web page |
| `Open app download`       | App prompt download link click                           | `path`, `platform`, `label`, `href`                          | none                                                           | Any non-excluded mobile web page |
| `Dismiss app download`    | App prompt dismiss button click                          | `path`, `platform`                                           | none                                                           | Any non-excluded mobile web page |
| `Guide-to-route click`    | Guide route link click                                   | `path`, `guide`, `route`, `river`, `source_page`             | `state`, `region`, `href`                                      | Guide pages                      |
| `Open route directions`   | Launch, landing or shuttle directions link clicked | `/rivers/` and validated embed referral tags when present | none | Route detail access plan |
| `Open route planner`      | Discovery card opens a route with a selected access pair | `path`, `route`, `river`, `state`, `region`, `label`, `href` | none                                                           | Home or Explore                  |
| `Route planner view`      | Access planner initializes on a route detail page        | `path`, `route`, `river`, `state`, `region`                  | `put_in_id`, `take_out_id`, `segment_distance_miles`, `source` | Route detail access plan         |
| `Select route segment`    | Paddler changes the put-in or take-out                   | `path`, `route`, `river`, `state`, `region`                  | `put_in_id`, `take_out_id`, `segment_distance_miles`, `source` | Route detail access planner      |
| `river_hub_viewed`        | A successfully loaded river hub becomes usable           | `path`, `river`, `state`, `region`                           | `river_id`, `trip_option_count`                                | Web/mobile river hub             |
| `corridor_trip_selected`  | Paddler chooses a trip option inside a corridor          | `path`, `river`, `state`, `region`, `label`                  | `corridor_id`, `trip_option_count`, `source`                   | Web/mobile river hub             |
| `Open site search`        | Header search button click                               | `path`                                                       | `source_page`                                                  | Any page                         |
| `Submit location search`  | Homepage location search form submit                     | `path`                                                       | `source_page`                                                  | Homepage                         |
| `Use current location`    | Current-location button click                            | `path`                                                       | `source_page`                                                  | Homepage                         |

Non-conversion helper events may exist for product diagnostics, such as `Open route alert`, `Open route request`, `Open condition report`, `Open route map`, `Open related route`, and `Open route update`.

## Dashboard And Reporting Spec

### Automated weekly product report

Run locally:

```sh
npm run metrics:weekly
npm run metrics:weekly -- --output-dir reports/weekly
```

The command emits Markdown by default. With an output directory it also writes a machine-readable JSON report. Every source is isolated: missing Umami or Google setup is reported as `pending`, and a provider outage is reported as `error`, while the remaining sections still render.

`.github/workflows/weekly-product-report.yml` runs Wednesday morning and publishes both files as a 90-day GitHub Actions artifact. The Markdown is also placed in the workflow run summary. Wednesday is intentional: it reports the latest completed Sunday-Saturday week after Search Console's normal processing delay.

Read `sources.searchConsole.value.coverage` for current and previous totals, queries and pages independently. A failed request leaves other sections available. Missing or ambiguous totals are `null` in JSON and a dash in the table. Week-over-week change requires two observations and a positive baseline. An explicit zero against a positive baseline can show a 100% decline. A missing week cannot. Check downstream exports for null handling before comparing periods.

For an exact-page check, supply a public https://paddletoday.com URL without credentials, query parameters or a fragment. Never paste a trip invitation into workflow inputs. Inputs can be retained before the report starts. The report omits private and parameterized page labels and keeps only referrer hostnames.

Daily and weekly reports use fixed diagnostics for provider and storage failures, including a failed comparison week or 30-day traffic window. Missing or malformed traffic and cost totals are unavailable. A measured zero remains zero. The weekly JSON retains a valid current week when an optional window fails. Diagnose failures privately. Keep raw responses, credentials and command output out of issue reports and job summaries.

Repository configuration:

| Type     | Name                               | Purpose                                                                    |
| -------- | ---------------------------------- | -------------------------------------------------------------------------- |
| Variable | `GOOGLE_ANALYTICS_PROPERTY_ID`     | Optional override; Firebase-linked GA4 property `538058487` is the default |
| Variable | `SEARCH_CONSOLE_SITE_URL`          | Optional override; defaults to `sc-domain:paddletoday.com`                 |
| Secret   | `UMAMI_API_KEY`                    | Optional future enhancement if API access becomes available                |
| Variable | `UMAMI_WEBSITE_ID`                 | Optional override; the current public website ID is the default            |
| Secret   | `CLOUDFLARE_API_TOKEN`             | Existing Cloudflare read token                                             |
| Secret   | `CLOUDFLARE_ZONE_ID`               | Existing Cloudflare zone ID                                                |
| Secret   | `AZURE_CREDENTIALS`                | Optional Azure service principal JSON for cost data                        |
| Secret   | `RIVER_ALERTS_CONTAINER_SAS_URL`   | Existing read-capable alerts SAS URL                                       |
| Secret   | `ROUTE_REQUESTS_CONTAINER_SAS_URL` | Existing read-capable route-requests SAS URL                               |

Google authentication is keyless:

- Service account: `paddletoday-metrics@paddletoday-9933a.iam.gserviceaccount.com`
- Workload identity provider: `projects/378411608143/locations/global/workloadIdentityPools/github-actions/providers/github`
- Trust condition: only `EckceptionalSolutions/PaddleTodayV2`
- GitHub workflow permission: `id-token: write`
- OAuth scopes: read-only Google Analytics and Search Console access

The Analytics Data, Search Console, IAM Credentials, and Security Token Service APIs are enabled. The service account must remain a Viewer on GA4 property `538058487` and a user on the `sc-domain:paddletoday.com` Search Console property. No downloadable JSON key or GitHub secret is required.

The report covers acquisition quality, Search Console queries/pages, GA4 first opens, active users, engagement, channel quality, independent river-hub audiences, week-1 cohort retention, decision events, Cloudflare volume, Azure cost, alerts, and route requests.

The mobile activation table filters Android and iOS events to users whose [first session date](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) falls within the same Sunday–Saturday week. Someone who starts on Saturday has less time to act than someone who starts on Sunday. The query requests aggregate event and user counts only. First session dates serve as a filter and never appear in the output.

Read the overall audience for each action directly. The separate version breakdown describes the version at the time of the event. A user can upgrade during the week. Adding version counts can therefore double-count users. Neither table establishes an ordered sequence or separates testers from paddlers. The welcome event is armed by choosing guest access on the welcome screen. It can fire on a river hub, while `route_opened` requires route details. Only `route_save_added` confirms a new save. Older versions may report only `saved_river_toggled`, which also covers removals.

Each GA4 request must report its property time zone in [ResponseMetaData.timeZone](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData). The report checks each section against `METRICS_TIME_ZONE` (default `America/Chicago`), including both activation tables, the previous week and retention cohort. Named aliases such as `US/Central` are accepted. A matching UTC offset alone cannot establish that two reporting weeks align.

The hosted weekly job sets `METRICS_TIME_ZONE=Etc/GMT+5` to match the GA4 property. That means UTC−05:00 year-round. Use the same setting for local reruns. Check the product analytics time zone in the report before comparing manual web counts, especially for older reports generated in Chicago time. Search Console uses its own reporting dates.

If a zone is missing, invalid or different, the affected section shows an error in Data readiness. Its counts remain unknown. Other verified sections and web results remain available. If every mobile section fails, mobile analytics are unavailable. Check the property reporting time zone and the configured reporting week before rerunning or reconciling counts. Leave the gap open until both agree. The report omits the provider's raw zone and error details.

The mobile event query requests all tracked event names in one page. If GA4 [reports sampling](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData) or its [row count](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/RunReportResponse) disagrees with the page length, leave mobile event comparisons open. Check Data readiness and obtain a complete, unsampled report for the same week before reconciling. Threshold eligibility alone can occur with every row present. Missing names remain unknown, and an explicit zero remains zero in a valid response.

#### Comparing decision counts offline

The weekly dashboard shows `n/a` for outcomes a client cannot emit, a dash for an unobserved supported event and zero only for an explicit zero. A browser map link records a click. Only the mobile client reports successful or failed handoff to the operating system. The event section is partial when supported events are missing or ambiguous, even when all returned rows contain numbers.

For schema 3 reports, check `value.coverage.events` separately for Firebase and Umami. Only `ready` and `partial` allow the dashboard and reconciliation to use returned rows. If Data readiness shows `events invalid`, retrieve the original report and verify the affected section before relying on those counts. Visitor totals and the other platform remain available. Legacy reports without section metadata remain readable.

A route left mounted can qualify again on a later UTC day when it is brought back to the foreground or explicitly refreshed and the displayed call is current. A scheduled refresh alone cannot start a new visit. The existing return marker still counts only one qualifying return per browser or app per UTC day within 28 days. No route or date field is added to the event.

For independent review, record only aggregate counts in a local JSON file. Use the same Sunday through Saturday dates and timezone as the weekly report. For example, if Umami shows four directions clicks for that week, the file could contain the following.

```json
{
  "mode": "dashboard",
  "startDate": "2026-11-29",
  "endDate": "2026-12-05",
  "timezone": "Etc/GMT+5",
  "rows": [
    {"platform": "web", "event": "Open route directions", "count": 4}
  ]
}
```

Use `mobile` for Firebase and `web` for Umami. Take counts from the independent dashboard or a test log. Never copy the report back into its own check. Omit unavailable counts. Exclude raw exports, identities, URLs, locations and event properties.

```sh
node --import tsx scripts/reconcile-decisions.ts weekly-product-report.json aggregate-counts.json
```

The command reads local files only. Add `--json` for machine-readable comparisons. Exit 0 means all listed comparisons matched. Exit 1 means at least one check needs review, including a manual count with no independent weekly value. Exit 2 means invalid input. Manual counts remain separate from the weekly analytics and never fill missing automated data.

For an isolated test population use `controlled` mode. List the expected counts for each tested platform. This mode also flags unexpected positive outcomes on those platforms. Use dedicated fixtures or an approved test property. Production totals include unrelated events and cannot validate an isolated sequence. Do not infer visits, completion rates, partner attribution or retention from these counts.

#### Decision reporting and missing data

A week closes at the start of Sunday in the reporting time zone. The weekly command rejects a selected week that is still open before requesting provider data. For imports, the report timestamp must include UTC or a numeric offset. Both the report timestamp and the review clock must be past Saturday in the reporting zone. If an export was generated early, collect it again after the week closes. Keep the original timestamp intact.

Weekly JSON version 3 preserves independent event counts. Read `sources.firebase.value.coverage` and `sources.umami.value.coverage` before using a section. A provider with some successful requests can report `ready` alongside section gaps. The Markdown readiness table identifies those gaps. The adoption importer reads each provider's `coverage.events` and still accepts earlier reports without coverage.

| Section state | Interpretation |
| --- | --- |
| ready | The returned rows have usable counts. Omitted events remain unknown. |
| missing | No usable count was returned for the section. |
| partial | Some returned counts are missing, invalid or ambiguous. Use only the observed rows. |
| error | That request failed. Check access or service health before retrying. |

Only an explicit zero is a measured zero. A missing acquisition week or a zero denominator cannot establish a rate. A source without any successful requests stays unavailable. Web visitor summaries use the visitor count only. The browser query runs from Sunday local midnight up to the next Sunday in the configured reporting zone. Verify that the GA property uses that zone before comparing channels. The separate return event uses UTC days.

`Open route directions` previously covered shuttle directions. The new web count adds launch and landing directions. Mark this change in any historical comparison. A click does not prove an app opened or a person arrived. Mobile reports system acceptance and failure separately. Keep the channels separate even when using the adoption report's legacy `directionsOpens` field. No row counts unique paddlers or establishes an ordered conversion rate.

For a controlled check, run `node node_modules/vitest/vitest.mjs run scripts/lib/weekly-decision-report.test.ts scripts/lib/adoption-metrics.test.ts scripts/lib/decision-metrics.test.ts`. Use a local build with `PUBLIC_EMBED_PARTNERS=sample-club` and a saved tracker script for `node scripts/check-telemetry-privacy.cjs dist <tracker.js> <counts.json>`. The last argument is optional and saves five aggregate counts only. The check intercepts network requests locally. Keep synthetic counts separate from customer reports and never enable the sample partner in a release.

### Corridor pilot report

The automated weekly report is the default funnel view. For a state-level pilot breakdown, export `river_hub_viewed`, `corridor_trip_selected`, and route-detail opens (`Route view` / `route_opened`) from Umami/Firebase as JSON, then run `npm run routes:report:corridor-funnel -- path/to/export.json`. The report separates Minnesota, Wisconsin, and Iowa by state and calculates both trip-option selections and route-detail opens divided by river-hub views. Keep session or user identifiers in the export so the report can deduplicate the funnel at the user/session level.

Do not build a dashboard unless the product adds an internal reporting surface. For now, report from Umami, Search Console, Cloudflare, Firebase, and API/server health.

### Acquisition

- Organic search from Search Console and Umami source/medium.
- Referral, direct, and social visits from Umami.
- Query and page impressions/clicks from Search Console.

### Landing Pages

- Homepage.
- Guide pages.
- Route detail pages.
- State pages.
- River hub pages.

### Engagement

- `Route view`.
- `Guide-to-route click`.
- `Open site search`.
- `Submit location search`.
- `Use current location`.

### Conversions

- `Submit route request`.
- `Toggle favorite` where `label=save`.
- `Submit route alert`.
- `Share route`.
- `Open app download`.
- `Submit condition report`.
- `Submit route photos`.

### Mobile

- App opens.
- Route opens.
- `explore_filter_applied`.
- `route_planner_opened_from_filter`.
- `route_planner_viewed`.
- `route_segment_selected`.
- `river_hub_viewed`.
- `corridor_trip_selected`.
- Saves.
- Alerts.
- Directions.
- Route reports and photo contributions.
- Crash-free sessions/users.

### Operational

- Cloudflare requests, visits, transfer, and regional spikes.
- Cloudflare and server 4xx/5xx changes.
- `/health` and `/health/ready`.
- `/api/rivers/summary.json` and route-detail API health.
- Mobile API diagnostic failures.

### Planner funnel

For the segment-aware discovery release, review this sequence weekly:

`Open route planner` / `route_planner_opened_from_filter` -> `Route planner view` / `route_planner_viewed` -> `Select route segment` / `route_segment_selected` -> route save, directions, share, or alert.

Use the web and mobile event names separately, then compare the rate of planner opens that reach directions or saves. A planner view without a manual segment change is a valid success path when the discovery card already supplied a deep link.

## Weekly Cadence

Every Wednesday, review the prior complete Sunday-Saturday report:

1. Search Console: top queries, top pages, new indexed route/guide pages, coverage issues.
2. Umami: acquisition mix, top landing pages, route entry pages, conversion counts.
3. Guides: guide page visits, `Guide-to-route click`, downstream route conversions.
4. Routes: top organic route landing pages, `Route view`, alerts, saves, shares, reports.
5. App download: prompt views and opens by platform; Firebase `first_open` is the install proxy.
6. Firebase: mobile first opens, active users, acquisition channels, engagement, week-1 retention, route opens, saves, alerts, and reports.
7. Cloudflare/API: request volume, 4xx/5xx, health checks, suspicious spikes.

## External Setup Status

- Google Search Console domain ownership is verified for `paddletoday.com`.
- The reporting service account has Viewer access to GA4 property `538058487` and Restricted access to `sc-domain:paddletoday.com`.
- Keyless GitHub Actions authentication is configured through the repository-scoped Workload Identity provider listed above.
- Submit `https://paddletoday.com/sitemap-index.xml` if it is not already present in Search Console.
- Review Umami manually until API access is available on the chosen plan.
- Set `PUBLIC_UMAMI_SCRIPT_SRC` only if a custom/self-hosted script is used.
- Confirm Cloudflare API token and zone ID for operational summaries.
- Confirm Firebase events are arriving for production mobile builds after store release.
