# PaddleToday engineering verification

Isolated branch `codex/decision-integrity`, based on verified main `20c3e81bb`. Local fixtures only. The original audit and user changes remain in the original checkout. No external rollout is authorized. Tests run on Windows with Node 24.14 and the locked dependency tree plus locally cached Windows bindings.

## 1. Current alerts

| Synthetic input | Original route | Patched route | Decision |
| --- | --- | --- | --- |
| Rice Creek, steady 7.10 ft, clear, 72°F | trigger | trigger | Ready, 100 |
| Wind 20 / 21 mph | trigger / trigger | skip / skip | Skip, 85 / 75 |
| Gust 30 / storm later | trigger / trigger | skip / skip | Skip, 75 / 79 |
| 962 two-sided ideal profiles, 20 mph | 962 triggers | 0 triggers | 962 Skip |
| Blocked high → Ready × 3 concurrently → blocked → Ready | initial false positive possible | one per test subscription | mock push and log email |

Replayed audit trust-probe.mts before and after with clock 2026-06-12T16:00Z, passing that same clock to area Today after adding the age guard. `src/lib/alert-policy.ts` gates setup, evaluator, area Today, push and email. High score plus missing, unknown, Verify, Skip or Withheld cannot authorize an above-threshold send. A rejected sample breaks pending rearm, preserving delivery time and prior crossing state. A trusted subthreshold reading with a known non-withheld call starts or continues a two-hour drop. Creating a blocked subscription starts it armed. A prior send needs a real rearm. Existing 12-hour cooldown still applies. Same-process evaluations serialize. Distributed delivery is covered separately in task 5.

`packages/api-contract/src/today-board.ts` no longer assumes omitted readiness means Ready on Today. Older incomplete payloads show no call until refreshed. Updated affected board, Explore and hub fixtures to explicitly supply readiness. Forecast remains separate. `src/lib/scoring.ts` reports gusts and checks severe weather before cold-air caution. No changes to schedule or raw score calculation.

`src/lib/alert-integrity.test.ts` covers real scoring and serializers, 19/20/21 mph, cold overlap, storms, gusts, stale/expired and malformed samples, denial at transport, concurrency and interrupted rearm. Full Vitest root 1,866 passed, two optional tests skipped. Five workspace suites 528 passed. Typecheck passed. Scoring sensitivity had zero changed scenarios. If confidence in policy is lost, pause affirmative delivery, retain the deny guard and revalidate snapshots before any separately approved restart. Do not restore the permissive sender.

## 2. Diagnostic privacy

| Flow | Before | Patched export |
| --- | --- | --- |
| API client → Cloudflare → request handling | /api/mobile/summary.json?latitude=[coordinate] and raw malformed targets | Endpoint family, HTTP code or interrupted, timing |
| Query / mutation → Crashlytics | Full serialized key, original error, free-form extras | river-summary, query_error, http_error, 403 |
| Public web → Umami | Selected city, guest start and end in URL, custom href | Static build path, allowed event names, bounded dimensions, validated route-embed tags |

The functional request still contains authentication and exact location. No proxy, GPS selection, cache, or deep link behavior changes. Installed Azure Monitor 1.19.0 places its own metric processor before extensions and the batch exporter after them. Replaced automatic collection with an isolated provider (sdk-trace-base 2.10.0 and Azure trace exporter beta.44). Only manually constructed server spans are created. This sacrifices automatic dependency traces, exception details and log collection. Updated runtime package externals, manifest and lock. API request logging also drops raw targets. No claim about independent platform logging or automatic native SDK collection.

Key files are server telemetry, bootstrap and API server, mobile app-providers, diagnostic-fields and observability, BaseLayout, analytics.js, embed-referrals and privacy page. Tests include in-memory OTel spans, mobile SDK mocks, and scripts/check-telemetry-privacy.cjs with a local copy of the audit tracker (SHA256 starts 417a0b92). Original replay caught lat/lng/place and start/end/timeZone. Patched 5,542-page guest build intercepted 4 Explore events, 6 route events and 0 private trip events, including a valid referral, hostile nested custom fields, referrer and double encoding. The final browser check also rejects slug-shaped private text on brand landings. The static embed-attribution.json endpoint lists public catalog slugs and comma-separated PUBLIC_EMBED_PARTNERS set at build time. A missing or unknown partner becomes unattributed. A route outside the catalog cannot produce a referral. The test build used only sample-club. Register approved public tags before rollout to preserve named attribution. Attribution during the short lookup window can be lost. API and referral tests 7 passed, targeted mobile 15 passed and typecheck passed.

**Separate review requiring approval.** Inventory access roles, log sinks, forwarding, exports, backup lifetimes, retention and holds for hosting, edge, Azure, Firebase and web analytics. Use aggregate field-presence counts without reading raw customer values. Ask the data owner to review necessity, least privilege and shortening or deleting historical data under required holds. Record approval, scope, evidence of enforcement and monitoring before changing settings. No retention or access changes here. On failure disable request telemetry via DISABLE_REQUEST_TELEMETRY=1, omit the public tracker, and build with EXPO_PUBLIC_DISABLE_DIAGNOSTICS=1. Confirm native collection settings separately before rollout.

## 3. Gauge series

[Per-route comparison](gauge-exceptions.md). 15 different units and 48 equal-unit site or provider changes. None has a reviewed equivalent profile. All 63 fallback fixtures became Withheld with zero incompatible threshold assessments, 7 changed rating tiers and 3 lost affirmative Ready calls. Zero changes in 63 paired primary scores, tiers, calls or gauge bands. This measures controlled cases, not live prevalence. The synthetic Ontario USGS response produced a 93 ft assertion on main. Now the 9 ft reading from USGS 05407468 is preserved as timestamped gaugeContext. The scored gauge is absent, the 93 cfs profile stays in its original units and no flow graphic or eligible alert is produced.

Changes cover gauge-compatibility, rivers, scoring, types, serializers, snapshot-summary-fallback, river-snapshots, condition-zones, alert-policy and the shared contract. A later same-series alias must be explicitly reviewed, use the identical provider, site, parameter and unit and document the same datum for stage. The raw measurement cache includes the source identity. Scoring rechecks authority independently. Existing USGS code sorts observations and verifies station, parameter and units. Unknown trend remains unknown. No stage conversion. Alternate context is admitted under 24 hours at scoring time. Compatible stale data on fallback routes is historical only after the provider threshold (USGS 180 minutes, DNR 360), with no forecast or readiness and a 48-hour scoring cutoff. Stale snapshot protections still apply.

Verified the USGS/NWS replay and gauge-compatibility, scoring, rivers, snapshots, USGS tests including mock planner, mobile, alerts, gauge graphic, recovery, unknown trend and independently severe weather. Fixed inconsistent station IDs and observation dates in calibration fixtures. Sensitivity passed all 32,608 scenarios, zero changed from comparable baseline entries. The earlier experiment withholding all stale historical numbers changed 64 scenarios and was discarded.

**Approval needed before rollout.** Review every exception with hydrology owners. New condition-zone keys exclude older affected detail, group, summary and weekend data. Stage a complete refresh, verify per-route counts, flush affected edge/mobile caches and validate the new generation before allowing sends. Never relabel old snapshots. Rollback must retain exclusion or suppress these routes and gate forecasts and alerts until clean regeneration. No live invalidation or data mutation performed.

## 4. Durable deletion

Reproduced the pinned 202 mobile success message and the 26 unrelated trips case (25 ETags changed). New path in account-sync-storage, account-deletion, account-auth, trip-maintenance, accounts route, trip-storage and blob-storage, with shared API client status and mobile account-screen/web account-page updates.

```text
recent authenticated DELETE → requested (durable sync barrier)
 → processing → account tombstone → trip pages → logs → photos → photo bytes
 → emptied index → identity removal → identity verified absent → complete
           any failure → retry-needed → next maintenance pass
```

A request records intent before account data is cleared. The five-minute API trip-maintenance loop visits 25 marker records per page with a stored cursor. Each pass resumes a bounded trip batch per pending identity. Multiple instances can retry conditional writes. GET reads status only. Existing requested markers are discovered automatically, including accounts with completed trip cleanup. For older orphan deleting account documents with no marker, require an authorized reconciliation that verifies the original request and creates the missing marker. Never infer deletion from absence of activity. Firebase admin now initializes even in a cold process without an authenticated client. No deletion completion on 202, failed identity verification or failed final write. Accepted requests clear local data and sign out promptly. A signed-out client cannot confirm the final result on a later visit without valid authentication.

Retention boundary is active sync data, owned trip and link content, individual logs, tracks and photos and the login identity. Empty account and index tombstones, a minimal deletion record and other members' independently owned records remain. This does not certify provider backups, soft delete versions, published contributions or independent notification records. Review those policies and verify storage list/read/write/create/delete, binary removal, correct Firebase project, worker uptime and existing pending population before rollout. Enable TRIP_MAINTENANCE_ENABLED only in an approved environment. Monitor checkpoint age, retries, oldest pending seconds, scan failures and full cursor rotations. Missing two five-minute checkpoints or increasing pending age requires investigation. Pause the worker during an incident, keep tombstones and sync denial in place, fix permissions or service health, then resume from durable cursors. Never restore removed data as rollback.

56 targeted tests passed across trip, blob, sync repository, account API and both UI handlers. Mocked clients covered HTTP 202 even with a contradictory success body. Simulated 0/24/25/26/76 related and unrelated trips, 27 pending markers with a fake clock, duplicate requests, storage conflicts, interruptions at all trip stages, owner and partner data, private track/photo removal, revoked links, expired auth, missing identities, failures before and after identity deletion. The process-recreation tests use fresh service objects on retained synthetic storage without a subsequent GET. No real identities, cloud storage, live maintenance or device sign-out.

## 5. Notification shadow

`node --import tsx scripts/simulate-alert-coverage.ts` reproduces [the synthetic ledger summary](shadow.json). See [disabled proposed configuration](notification-owner.proposed.json). Local code only, no scheduler edits. 84 targeted alert, receipt, history and snapshot tests passed, plus typecheck.

The audit observed 20 workflow creations against 480 alert slots at :05/:35 and 20 against 240 history slots at :12. There were 11 push failures across green runs. These totals do not establish cause, publication counts or missed crossings. The :07/:37 worker logs after a single detail readback. A scheduled workflow polls latest, so a skipped generation cannot be reconstructed from one later read. The old history task scores again. No live settings or credentials were examined.

**Proposal.** After complete generation validation, publish an immutable manifest, retain matching details and use one ordered consumer with a durable watermark and one checkpoint per publication, including zero recipients. Observe expected slots independently. Page separately for publication overdue, published but unchecked, generation mismatches, quota deferral, missed hourly history, provider rejection, unsettled receipts and abandoned claims. Capture history from the first valid generation per UTC hour and record gaps without inventing backfill. Treat 429 as deferred until a new eligible generation. Never retry an ambiguous acceptance. Require reconciliation or a confirmed drop and rearm. Disable older senders before any real switch. In the local prototype, a crash leaves a visible claim. A real queue, provider handoff, independent watchdog, receipt polling and production authorization remain future work.

| Synthetic seven days | Result |
| --- | --- |
| Expected / published / fully checked / within 10 min | 336 / 334 / 332 / 331 (99.10% of published) |
| Evaluated / eligible / unsubscribed before handoff | 20,853 / 567 / 1 |
| Recorded acceptances / provider receipts / pending | 440 / 377 / 63 |
| Failures / extra acceptance lost to crash | 126 / 1 unknown to sender |
| History / duplicate acceptances / ineligible sends | 168 hours / 0 / 0 |

One-worker and two-worker seven-day simulations returned identical counts. Additional negative controls covered armed Skip, Verify, Withheld and unknown decisions, mismatched and superseded data, and a new publication during the subscription recheck. Local log email is recorded as simulated. Expired receipts remain unresolved and suppress re-sending the same delivery. Eight affected intervals are listed in shadow.json. Fake provider truth is used solely to verify crash handling. Tickets and successful provider receipts do not prove phone display. The local alert evaluator skips unchanged writes, rechecks active subscriptions and shares snapshot reads. Server entrypoints signal nonzero status for failed delivery or receipt processing. Provider messages are bounded, and expired receipts count as unresolved. Shadow code is intentionally disconnected from the sender. The old sender alone does not gain distributed exactly-once delivery.

**Cost model for one unchanged generation.** The audit average of 63.1 evaluations is approximated by 63 synthetic subscribers. One shared detail, fixed-width timestamps and compact UTF-8 JSON. Original control uses the prior one document read/write per recipient, calculated from measured serialized size. The proposed in-memory adapter counts each actual operation including state reads and generation checkpoints. Excludes headers, retries, compute, transition writes, history and receipt polling.

Subscribers | Original reads / writes / total bytes | Proposed reads / writes / total bytes
--- | --- | ---
63 | 65 / 63 / 3,304,906 | 66 / 3 / 26,613
630 | 632 / 630 / 328,770,681 | 633 / 3 / 261,315
6,300 | 6,302 / 6,300 / 32,931,478,841 | 6,303 / 3 / 2,613,996

At the audit assumption of $0.00001 per write and 1,440 monthly generations, that write component is about $0.91 / $9.07 / $90.72 versus $0.043 per month at each scale for unchanged observations. This is a model, not a bill or current price quote.

**Separate approval before real shadow or cutover.** Confirm release build IDs, Expo project and Android FCM project alignment, service permissions, iOS push entitlement and environment without logging secrets. With separate consent use test devices to verify token registration, permission, channel, foreground/background handling, acceptance IDs, receipt success and visible delivery. Test invalid credentials, rate limits and stale token deactivation. Run an approved read-only seven-day shadow, reconcile every interval, require ≥99% timely, zero duplicates and zero eligibility violations. Stop old schedules, drain in-flight jobs, transfer state and verify a single owner before enabling. On incident stop delivery, quarantine uncertain claims, preserve checkpoints and restore a single guarded owner only after review. Do not replay expired advice.

## 6. Shared trip entry

Replayed the pinned Expo Web build with a synthetic token long enough to pass the contract. The correct plan appeared in 0/3 first sessions and 2/2 returning sessions. The fresh sessions lost the destination after a successful lookup. A read-only 503 said changes were saved locally.

Selectively adapted the local shared-trip-plan component and shared-trip-entry browser tests to the main contract. Updated mobile +html, +native-intent, root layout, incoming-route-link, shared-trip-entry, onboarding, account entry, app-providers and trips-screen. The launch gate waits for Welcome before lookup. A validated link creates a random handle. Only the handle travels through navigation or pending preferences. New links supersede old ones. A read-only request has no account credentials and retries without a sync claim. Resume clears the previous plan and rechecks access.

The local handoff expires after 15 minutes, independently of server revocation. Native uses device-only secure storage and Expo Web uses tab session storage. Expiry is checked on read and while displaying the plan. A closed process cannot erase an expired entry until it runs again. Inbound query credentials still reach the initial first-party server. Prefer fragment links, enforce redaction at the host and check browser/OS histories separately. The web document scrubs the active history entry before routing and suppresses referrers. These protections cannot erase upstream logs or older browser entries.

All 33 Playwright checks passed across Welcome and shared entry. Correct plans appeared in 10/10 fresh and 10/10 returning attempts with distinct titles and meeting notes, access points, dates and launch times. Checked 320/390 px, light/dark, 24 px text, contrast and wrapping, reload during Welcome, newer links, malformed input, invitation preview, 404/410, resume, and 503 then Retry. No test credential in active browser URL, history state, localStorage, console or subrequest URLs and referrers. The synthetic storage test excludes private logs, tracks, photos, members and preparation from public reads.

Native intent, secure-store persistence across module recreation, replacement and expiry passed with mocks. No installed Android or iOS device, actual keystore, universal-link association, OS text scaling or installed browser history verified. With separate device approval, repeat the same 20 cases per platform with process kill, locked device and resume. If verification fails, disable the handoff, keep credential stripping and offer a fresh link. Never restore raw credential-bearing return targets.

## Reproduction and boundaries

Run from this checkout with locked dependencies, local fixtures, no provider credentials and live planner tests disabled. The web replay takes an existing local tracker script. Use the hardware-resolved worktree path for Metro on Windows if the parent is a junction.

```powershell
$env:CI='true'
$env:PADDLETODAY_TEST_LIVE_PLANNER='0'
$env:ASTRO_TELEMETRY_DISABLED='1'
npm run typecheck
npm run scoring:sensitivity:check
node node_modules/vitest/vitest.mjs run --maxWorkers=4
foreach ($w in 'api-contract','api-client','geo','trip-pack','mobile') {
  npm run test --workspace "@paddletoday/$w" -- --maxWorkers=3
}
node --import tsx scripts/simulate-alert-coverage.ts
$env:PUBLIC_EMBED_PARTNERS='sample-club'
node node_modules/astro/bin/astro.mjs build --outDir .local/registryweb
node scripts/check-telemetry-privacy.cjs .local/registryweb "$env:LOCAL_TRACKER_JS"
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_PUBLIC_API_BASE_URL='http://127.0.0.1:4482'
node scripts/test-mobile-web-export.mjs shared-trip-entry onboarding --reporter=list
```

**Final integrated run.** Typecheck passed including mobile. Vitest passed 1,883 root and 531 workspace tests (2,414 total). Two opt-in live planner tests were skipped. The scoring check passed 32,608 cases over 1,512 scored routes with zero changes among comparable scenarios. The routine route data audit still flags 889 existing planning issues and 68 deferred checks. These assignments do not certify planning itineraries. The 5,542-page public build and all five intercepted browser scenarios passed. Set LOCAL_TRACKER_JS to the local tracker path before replay. No production measurements, real accounts, live provider tests, settings changes, notifications, releases, push or merge.
