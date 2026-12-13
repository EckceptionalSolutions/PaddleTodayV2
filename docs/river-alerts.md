# River Alerts

Paddle Today supports simple route alerts for threshold crossings:

- Notify me when this route becomes `Good`
- Notify me when this route becomes `Strong`

Paddle Today can send email alerts and phone push alerts for named route pages. It does not send on every score change.
Every alert email includes a signed unsubscribe link, so users can turn off an email alert without creating an account.

The mobile app also supports separately opted-in area notifications for nearby Today and Weekend opportunities. Area notifications use the user's selected planning location and travel range, are evaluated by `npm run area-notifications:evaluate`, and are disabled by default in production until `AREA_NOTIFICATIONS_ENABLED=true` is configured.

## How it works

1. A user submits an email or phone alert from a river detail page.
2. The alert is stored in durable JSON-backed records using the same local/blob storage pattern as snapshots.
3. The scheduled `Paddle Today River Alerts` workflow is scheduled every 30 minutes at `:05` and `:35`.
4. The evaluator reads the latest stored river detail snapshot for each active alert.
5. An alert only sends when the route crosses from `below_threshold` to `at_or_above_threshold`.

## Trigger rules

- `good` alerts fire when the route rating is `Good` or `Strong`
- `strong` alerts fire only when the route rating is `Strong`
- alerts only evaluate when:
  - the snapshot is fresh enough
  - live data is `live`
  - confidence is `Medium` or `High`

New alerts use those same evidence checks when establishing their initial state. A stale, degraded, offline, or low-confidence snapshot never marks a new alert as already above threshold; the alert waits for the first eligible crossing instead.

Threshold, nearby Today and Weekend evaluators share the newest observed generation in `publication.json` under the alerts prefix. The record contains only a timestamp. Keep it with the alert store across restarts and rollbacks. The first live evaluation initializes it. A dry run never advances it. An older publication or an unreadable marker blocks handoff, even if the summary ETag matches. Each new generation costs one conditional write across the roster, plus a read per evaluation and a recheck before each proposed delivery. This protects against regression after observation. It cannot detect a newer publication that no evaluator saw or prevent the producer from overwriting files.

Alerts do not resend while the route stays above threshold. They can send again only after:

1. eligible snapshots keep the route below threshold for at least two hours, measured between generation timestamps. Reading the same data late cannot extend this interval
2. then later crosses back above threshold

This sustained-below re-arm window prevents a brief gauge or forecast wobble from creating another notification. An extra 12-hour cooldown is also applied as a final guardrail.

## Storage

App/API runtime env:

- `RIVER_ALERTS_CONTAINER_SAS_URL`
- `RIVER_ALERTS_BLOB_PREFIX=river-alerts`
- `ALERTS_SIGNING_SECRET`

Optional local storage:

- `RIVER_ALERTS_DIR`

Stored files:

- `river-alerts/alerts.json`
- `river-alerts/events.json`

## Delivery

Customer threshold email and push both default to **hold**, with independent release times. This changes the previous email default. An unset email start will pause threshold email on upgrade even when Azure is configured. Push covers route, Today and Weekend alerts. Holding one channel leaves the other channel's gate unchanged. Receipt reconciliation continues. A held opportunity does not claim a send or consume the crossing or window. It can still qualify on a later publication. Other eligibility checks and area opt-in continue to apply.

Use the GitHub Actions repository variables `ALERT_EMAIL_START_UTC` and `ALERT_PUSH_START_UTC` for the scheduled evaluator and the same environment variables for any separate evaluator. Unset, empty or `hold` suppresses that channel. Use only a UTC ISO instant ending in Z, with seconds and optional three-digit milliseconds. Other values, including `true`, fail closed and signal an evaluation error. An armed evaluator also requires its clock to reach the start and the snapshot generation to be strictly newer. Check the held count and mode with the generation time.

The workflow omits the Azure email connection when the email start is absent or held. Missing required mail settings for an armed start fail the workflow, hold email and allow the other evaluations and receipt checks to proceed. Check each mode and held count separately. A zero count can mean no qualifying crossings. Held runs still observe publications, reconcile durable events and track below-threshold conditions. Unresolved attempts remain quarantined during a hold.

1. Before restoring provider credentials, verify the hold is deployed on every sending path. Account for queued or running jobs and old revisions, including manual reruns that ignore this setting. Confirm email and pending receipt processing separately.
2. With approval, check each supported device using the isolated test below. A provider receipt alone cannot establish display or tap behavior.
3. Only after separate activation approval, set a fresh UTC boundary for the approved window. Do not backdate it. Check the next publication, provider tickets, receipts and duplicate counts.
4. To pause, restore `hold` and check in-flight runs. A setting change cannot recall accepted messages or change an existing job's environment. Preserve claims, tickets and the publication marker. Keep the hold in place through rollback or isolate provider access before returning to a version without it.

The scheduled workflow sends email with Azure Communication Services Email and push notifications through Expo's push API. Each crossing gets a stable delivery key. Azure receives that key as its operation ID, making a retry of the same crossing idempotent.

Expo's initial response is only an acceptance ticket, not proof of delivery. Each scheduled run also reconciles tickets that are at least 15 minutes old:

- successful receipts are marked `delivered` in storage and confirm provider handoff only. Verify device display and opening separately
- provider errors are retained on the alert event for operations review
- `DeviceNotRegistered` receipts deactivate the affected phone alert
- tickets that cannot be reconciled within Expo's 24-hour receipt window are marked `unresolved`

Receipt reconciliation is an `always()` workflow step. Pending tickets from earlier runs are still checked when the current evaluation step fails, so a transient scoring or email failure does not strand accepted push tickets.

GitHub secrets and variables:

- secret: `RIVER_SNAPSHOT_CONTAINER_SAS_URL`
- secret: `RIVER_ALERTS_CONTAINER_SAS_URL`
- secret: `ALERTS_SIGNING_SECRET`
- secret: `ACS_EMAIL_CONNECTION_STRING`
- variable: `ALERT_EMAIL_START_UTC` (defaults to hold)
- variable: `ALERT_PUSH_START_UTC` (defaults to hold)
- variable: `RIVER_SNAPSHOT_BLOB_PREFIX`
- variable: `RIVER_ALERTS_BLOB_PREFIX`
- variable: `ALERTS_FROM_EMAIL` (optional, defaults to `river-alerts@paddletoday.com`)
- variable: `ALERTS_REPLY_TO_EMAIL` (optional, defaults to `river-alerts@paddletoday.com`)
- variable: `SITE_URL` (optional, defaults to `https://paddletoday.com`)

App/API runtime env if you also want runtime delivery parity:

- `ACS_EMAIL_CONNECTION_STRING`
- `ALERTS_FROM_EMAIL=river-alerts@paddletoday.com`
- `ALERTS_REPLY_TO_EMAIL=river-alerts@paddletoday.com`

`ALERTS_FROM_EMAIL` must use a sender username configured on the Azure Communication Services Email domain. The current Paddle Today email domain has `river-alerts@paddletoday.com` configured for alert delivery.

## Local testing

Create a route alert locally:

```powershell
Invoke-WebRequest `
  -Method Post `
  -Uri http://127.0.0.1:4322/api/alerts `
  -Headers @{ "accept" = "application/json"; "content-type" = "application/json" } `
  -Body '{"email":"you@example.com","riverSlug":"rice-creek-peltier-to-long-lake","threshold":"good"}'
```

Run the evaluator locally:

```powershell
npm run alerts:evaluate
```

Use an isolated fixture store with `ALERTS_EMAIL_PROVIDER=log`, no live credentials and push held for email simulations. The log provider also requires a start before the fixture generation and records simulated events. Keep both starts held for evaluation without simulated sends.

### Isolated device check

Preview locally without contacting Expo or accessing subscriptions. Plain invocation and both dry-run forms are previews. Raw token arguments are rejected.

```powershell
npm run alert:mock-push -- --slug=rice-creek-peltier-to-long-lake --dry-run
```

For an explicitly approved device test, supply only that device's Expo token through the private process environment (`MOCK_ALERT_EXPO_PUSH_TOKEN`). Repeat the preview to obtain a device-bound ID. Check the route and target independently. This diagnostic can send even during a customer hold. The next command sends **one real test notification**. Replace the placeholder with the ID, use the same machine, account and token within 15 minutes and pass no other arguments.

```powershell
npm run alert:mock-push -- --send-test=<preview-uuid>
```

The preview is claimed before the network request. Do not resend after an uncertain result. The notification expires after two minutes. Clear the token from the environment after the attempt. Keep the local records under `~/.paddletoday/device-checks` private, including provider tickets. To review a claimed attempt after restarting, use the same machine and account. This command only reads local files and needs no token.

```powershell
npm run alert:mock-push -- --status=<preview-uuid>
```

`ticketAccepted` is true for a verified ticket, false for a recorded refusal, and null when acceptance is unknown. A missing receipt leaves `providerReceipt` null. An interrupted attempt can remain unknown indefinitely. Keep the claim and do not resend. Neither command can establish device presentation.

A receipt lookup can contact Expo. A dry run blocks both sending and receipt lookup. With a recorded ticket, check the same ID after 15 minutes and before 24 hours. A pending result can be checked again. Expired tickets without a result are unresolved.

```powershell
npm run alert:mock-push -- --receipt=<preview-uuid>
```

Record ticket acceptance, provider confirmation, device display and route opening separately. A test never updates customer subscription records.

## Unsubscribe flow

- emails link to `/alerts/unsubscribe/`
- the page posts to `POST /api/alerts/unsubscribe`
- the alert deactivates only when the signed token matches the stored alert
- deactivation is idempotent, so a second click reports that the alert is already off
