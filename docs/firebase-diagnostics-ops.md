# Firebase Diagnostics Operations

Use this after Firebase Analytics and Crashlytics are enabled for preview or production native builds.

## Integration and event lookup

PaddleToday chose Firebase Analytics for product events and Crashlytics for native crashes and handled errors to keep launch diagnostics affordable. The [mobile observability wrapper](../apps/mobile/src/lib/observability.ts) forwards JavaScript events and exceptions in preview and production native builds. Development and Expo Go skip that forwarding. For native configuration, sign-in, and verification on a device, follow the [Firebase setup guide](mobile-firebase-setup.md).

To find the event name and properties for a particular action, search its call site from the repository root:

```sh
rg -n 'trackAppEvent\(|captureAppException\(' apps/mobile/app apps/mobile/src
```

The call sites cover route discovery, saves, reports, alerts, diagnostics, feedback and store reviews. The wrapper also records render failures. For an alert or support incident, use the event or error name from the affected version when filtering the console.

## Dashboard Checks

Weekly checks after launch:

1. Crash-free users and sessions.
2. New Crashlytics issues by app version.
3. `route_planner_opened_from_filter` to `route_planner_viewed`, grouped by `source`.
4. `route_segment_selected` count and median `segment_distance_miles`.
5. `api_diagnostic_failed` count by version and environment.
6. Route-report failure events.
7. Alert creation failure events.
8. Support-link opens after failed diagnostics.

Planner funnel:

`explore_filter_applied` -> `route_planner_opened_from_filter` -> `route_planner_viewed` -> `route_segment_selected`

Treat the first two events as discovery intent and the latter two as planner usage. Compare the funnel by `source`, `paddle_length`, and `paddle_time` when those properties are present. Do not interpret a missing `route_segment_selected` as a failure: a deep-linked or default plan can be useful without a manual change.

Launch-day checks:

1. Confirm first production events are arriving for the released version.
2. Confirm Crashlytics shows the production app version.
3. Confirm no new crash cluster appears after install/open/route detail.
4. Compare support emails against Firebase failures before opening a bug.

## Issue Triage

Escalate immediately when:

- a crash affects launch, route detail, Explore, Saved, or Weekend flows
- `api_diagnostic_failed` spikes for production users
- route report or alert creation fails for multiple users
- a support email and Crashlytics issue point to the same app version

Add a GitHub issue when:

- the issue has a stable reproduction path
- the issue affects a submitted store build
- the issue needs route-data or API changes

Keep private support details out of Firebase notes and public GitHub issues.

## Privacy Notes

Keep session replay, ad attribution, campaign analytics, identity stitching and precise location tracking outside the launch scope. Area notifications record lifecycle events without coordinates. Feedback events may identify the category and source.

Do not log:

- email addresses
- free-text feedback, feedback reply addresses or route report bodies
- photo contents or filenames
- exact user location
- health, rescue, legal, or private-property claims

Preferred event properties:

- route slug
- source screen
- app environment
- status code
- elapsed milliseconds
- coarse success or failure state
