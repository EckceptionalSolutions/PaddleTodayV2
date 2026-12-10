# Account and trip release guide

Use this guide to verify a change to guest planning, account-owned trips, shared itineraries, or private paddle logs. Record results against the candidate commit and signed app build before enabling a feature.

## What is available

| Surface | Verified behavior and evidence |
| --- | --- |
| Public website | On December 10, 2026, `/trips/` served **Plan a paddle** and `/account/` served the paused account experience. Visitors can save and reopen a plan in the same browser, share a float plan, and export a calendar event. [Guest planning release](https://github.com/EckceptionalSolutions/PaddleTodayV2/pull/119) |
| Production API | On December 10, anonymous GETs to `/api/account` and `/api/trips` both returned 401. `/api/trips/capabilities` returned version 1 with trips, Firebase authentication readiness, and trip storage readiness enabled. An authenticated read/write round trip is a separate release check. |
| Account-enabled website | The enabled build includes Google/email sign-in, account settings, saved routes, trip editing, collaboration, personal logs and photos. Website activation and the phone handoff have separate build flags. [Trips entry point](../src/pages/trips/index.astro) and [web feature flags](../src/lib/web-feature-flags.ts) |
| Native app | The October 5 signed Galaxy A14 preview exercised trip creation and editing, RSVP, vehicle and meeting details, draft recovery, and GPS recording. A follow-up recorded two separate private GPS recaps syncing and reopening against the production API. The October 6 integration record covers automated checks and browser layouts. The phone used an existing session and a stationary recording. Fresh sign-in, two-account collaboration, iPhone behavior, and GPS accuracy on a real paddle still need candidate evidence. [Android device evidence](audits/my-trips-android-qa-2026-10-05.json) and [integration evidence](audits/my-trips-main-readiness-2026-10-06.json) |

## Configure the candidate

- **Website.** Supply `PUBLIC_FIREBASE_API_KEY`, `PUBLIC_FIREBASE_AUTH_DOMAIN`, `PUBLIC_FIREBASE_PROJECT_ID`, and `PUBLIC_FIREBASE_APP_ID` for the intended Firebase web app. Enable Google and email-link sign-in in that project and authorize the website origin. Web email links return to `/account/web/`. Native callbacks use `/auth/callback`.
- **Web rollout.** The frontend workflow defaults all three flags to `0`. `PUBLIC_FEATURE_WEB_ACCOUNT_EXPERIENCE` selects the account interface. It defaults on in local builds when omitted. `PUBLIC_FEATURE_TRIP_APP_HANDOFF` exposes the phone link and QR in the enabled experience. `PUBLIC_FEATURE_SAVED_ROUTE_SYNC_CLAIM` controls the privacy wording. Verify cross-device saved-route sync before enabling that claim. Flag changes take effect in a rebuilt frontend. [Frontend publication workflow](../.github/workflows/azure-static-web-apps.yml)
- **API.** Match the Firebase Admin project to the frontend project. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` server-side and a private `TRIP_DATA_CONTAINER_SAS_URL` with read, write, create, delete and list access. The API can fall back to `ACCOUNT_DATA_CONTAINER_SAS_URL` with those permissions. Verify credential expiry, trusted proxy configuration and `TRIP_MAINTENANCE_ENABLED=1`. The maintenance task runs at startup and every five minutes. [Account setup](mobile-account-setup.md) and [maintenance implementation](../src/server/trip-maintenance.ts)
- **Mobile.** Check the selected build profile's API origin, account flag, Firebase provider settings, and signing identities. Rebuild after native permission, entitlement or app-link changes. [Build profiles](../apps/mobile/eas.json), [device setup](mobile-local-development.md), and [verified links](mobile-verified-links.md)
- **Local development.** From the repo root, run `npm run api:local` and `npm run dev` in separate terminals. The local API uses the public Firebase project ID and local account/trip files. Real Google/email sign-in still uses the configured provider. Privileged deletion needs a disposable identity in the candidate environment. [Local development and Windows install](local-development.md)

Private photos upload through the authenticated API. Exercise a 10 MiB source image through the candidate proxy. Storage decodes and normalizes it to JPEG (maximum 1,920 px), with limits of ten photos per log and 100 MiB per account. New invite links expire after seven days and view links after thirty. [Storage implementation](../src/lib/trip-storage.ts) and [shared limits](../packages/api-contract/src/trips.ts)

## Run focused checks

From the repository root after installing dependencies:

```sh
npx vitest run src/lib/trip-storage.test.ts src/server/routes/trips.test.ts src/lib/blob-storage.test.ts
npm test --workspace @paddletoday/api-contract -- trips.test.ts
npm test --workspace @paddletoday/api-client -- trip-repository.test.ts
npm test --workspace @paddletoday/mobile -- incoming-route-link.test.ts
```

For the guest web check, start a local server with `PUBLIC_FEATURE_WEB_ACCOUNT_EXPERIENCE=0`. Open the Saco River Fryeburg–Brownfield route, expand **Plan this paddle**, enter launch and take-out times, and save the plan. Open `/trips/` in the same browser, select the saved plan, and verify that both times persist. The [guest browser suite](../tests/visual/guest-trip-planning.spec.ts) still waits for the retired `data-plan-account` control in its shared setup. Use the visible disclosure for the rehearsal until that suite is updated.

For signed-in browser coverage, run this in a fresh PowerShell terminal from the repo root. The values configure a local-only Firebase fixture. Disable the Astro dev toolbar for this checkout so it cannot intercept a click on the Undo control.

```powershell
$env:PUBLIC_FEATURE_WEB_ACCOUNT_EXPERIENCE = '1'
$env:PUBLIC_FIREBASE_API_KEY = 'account-ux-test-key'
$env:PUBLIC_FIREBASE_PROJECT_ID = 'account-ux-test'
$env:PUBLIC_FIREBASE_AUTH_DOMAIN = 'account-ux-test.firebaseapp.com'
$env:PUBLIC_FIREBASE_APP_ID = '1:123456789012:web:fixture'
npx.cmd astro preferences disable devToolbar
node scripts/dev-web.mjs 4437
```

In a second terminal, point Playwright at that server. The suites intercept provider and account requests. Check the executed count since fixture tests skip when the flag is missing.

```powershell
$env:PADDLETODAY_BASE_URL = 'http://127.0.0.1:4437'
$env:PADDLETODAY_TEST_AUTH = '1'
npx.cmd playwright test tests/visual/account-hardening.spec.ts tests/visual/trip-coordination.spec.ts tests/visual/saved-routes-account.spec.ts --project=desktop-chromium --workers=1
```

Close the fixture terminals after testing. Run `npx astro preferences enable devToolbar` to restore the toolbar if you use it. Run `npm run verify` with the intended Firebase settings to test and build the actual candidate. Inspect the resulting assets for accidental fixture credentials before publication.

## Rehearse on the candidate

Use two disposable accounts and record the commit, environment, app build, device/browser, time, result and defect for each applicable row. Record identifiers for the build and test case only. Keep credentials, link tokens, exact track coordinates, and private trip content out of evidence.

| Check | Pass condition |
| --- | --- |
| Identity and handoff | Exercise real Google and email sign-in, provider linking, expired links, guest return and invite return. Open a specific trip by QR on signed Android and iPhone builds, cold and warm. Verify browser fallback when the app is absent and account isolation after switching users. |
| Plan and sync | Create two outings on one route. Import an older draft once, review its time zone, edit access and times on the phone, and see the changes on desktop. Exercise a saved route and note in both directions, including removal. Reopen an unfinished edit after restart. |
| Collaboration and privacy | Have the second account explicitly join, RSVP and edit vehicle/meeting details. Make conflicting online/offline edits and recover both users' intended changes. Revoke the invitation and current view link, remove a member with a queued edit, and verify access is denied. A previously copied fragment snapshot remains independent. |
| Logs, photos and GPS | Keep each paddler's logs, photos and track private from other members and public viewers. Queue real phone images offline, restart, reconnect and verify the text and images. Exercise denied location, start, lock screen, pause, resume, restart and finish on each signed platform. Compare the recorded track with the actual paddle. Verify Android's ongoing notification and the applicable Play foreground-service declaration. |
| Lifecycle and operations | Export, transfer ownership where applicable, then delete a test account after recent authentication. Interrupt cleanup and verify it resumes, including photos and memberships, while the other paddler retains their log. Verify private response caching, large-photo proxy limits, maintenance heartbeat, and alerts for sync, authorization, storage credentials and cleanup failures. |
| Usability and access | Have a paddler find a route, save it, invite someone, reopen it on a phone and add a private memory. Check keyboard and screen-reader flows, record where assistance was needed, and review privacy and deletion copy against the enabled behavior. |

## Publication and rollback

Record the known-good frontend and API revisions, signed app build, and intended flags. Check the candidate API capability response and anonymous 401s, then perform an authenticated trip write and read with the disposable accounts. Enable the handoff only after the signed build opens the right trip.

If the rollout fails, restore the known-good frontend or rebuild with the relevant web flag disabled. Keep the API compatible with already-installed clients and retain private trip data. Check `[trip-metrics]` for authorization, conflict and upload failures, and `[trip-maintenance]` for a successful heartbeat. [Deployment and recovery](operations/deployment-workflow.md)

The historical [first-release design](archive/2026-09/account-trip-features-release-plan.md) and [September readiness assessment](archive/2026-09/account-trip-release-readiness-plan.md) preserve the original scope and decisions.
