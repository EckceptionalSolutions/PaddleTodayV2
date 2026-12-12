# Mobile Area Notifications Runbook

Nearby Today and Weekend alerts require a separate opt-in. They use the selected planning location and travel range. The app does not track background location.

## Configuration

- `AREA_NOTIFICATIONS_ENABLED=false` by default in production.
- Set `AREA_NOTIFICATIONS_ENABLED=true` only after the mobile build containing the area-alert UI is available to testers or users.
- An enabled, isolated evaluator with `AREA_NOTIFICATIONS_DRY_RUN=true` counts eligible windows in `simulated`. It makes no provider request, writes no claim or event, and leaves previous claims untouched. Running with the feature disabled short-circuits evaluation. A disabled run cannot verify eligibility.
- Keep the existing `RIVER_ALERTS_CONTAINER_SAS_URL`, `RIVER_ALERTS_BLOB_PREFIX`, and `ALERTS_SIGNING_SECRET` configured. Area subscriptions and events are stored under `area-notifications/` in the alert container.

## Evaluation

```powershell
npm run area-notifications:evaluate
```

Use one scheduler. The sender reads committed snapshots and rechecks subscription preferences, publication versions, the local window and evidence freshness before each handoff. Windows use the time zone saved at enrollment or last update. The closing hour is excluded.

| Alert | Local handoff window | Maximum |
|---|---|---|
| Today | 7 a.m. to 4 p.m. daily | One per local day |
| Weekend | Thursday 3 p.m. to 8 p.m. or Friday 7 a.m. to noon | One per upcoming Saturday |

Both alerts can qualify on the same day. A missed Thursday forecast may qualify on Friday only after fresh evaluation. No overnight queue is replayed. Today needs a live, ready Good or Strong call. Weekend needs a dated Good or Strong outlook with live data and at least Medium confidence. See [the worker notes](engineering/2026-12-11/notification-followup.md#nearby-today-and-weekend-delivery).

The worker sets [Expo expiration](https://docs.expo.dev/push-notifications/sending-notifications/#message-request-format) to the earliest of the local cutoff, snapshot age limit, winter evidence expiry and 30 minutes from handoff. Provider expiration cannot guarantee when a phone displays a notification. Test locked devices and devices that reconnect after the cutoff.

New ticket events keep the generation and route count. The event's legacy text and route fields stay empty. Existing records remain readable. Each reservation precedes a single handoff and each ticket is persisted immediately. Up to 25 final subscription updates can share one conditional write. If it fails, a subsequent poll during the window can reconcile the saved tickets. Never resend an uncertain attempt to repair a counter.

## Release sequence

1. Keep production disabled while validating a separate, isolated instance with synthetic subscriptions, the evaluator enabled and dry run on. Confirm expected simulations, zero acceptances, zero sends and zero mutations.
2. After explicit approval, verify a preview build and approved devices in a separate test environment. Test opt-in, location change, quiet hours, travel across time zones, token replacement, cold-start taps, opt-out and receipt reconciliation.
3. Before any separately approved activation, verify the mobile build is available, check the saved time zone against the test device, verify the sender configuration, and ensure there is no overlapping worker.
4. Monitor unavailable or stalled generations, failures, uncertain attempts, tickets, receipts, user opens and opt-outs separately. A ticket does not prove delivery.

## Rollback

Pause the area scheduler and disable area delivery first. Retain attempts and receipts. Reconcile outstanding outcomes or let ambiguous windows close before restoring an older sender. An older version can allow overnight sends or record dry runs as sent. Keep route-specific alerts independent.
