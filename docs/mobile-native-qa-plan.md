# Mobile Native QA Plan

Use this before TestFlight, Google internal testing, and final MVP release.

## Devices

- iOS simulator: recent iPhone size.
- Android emulator: recent Pixel size with gesture navigation.
- Physical iPhone.
- Physical Android with gesture navigation.
- Physical Android with three-button navigation if available.

## Install Checks

1. Install a clean production or preview build.
2. Open the app without a local dev server running.
3. Confirm Today loads data from the production API.
4. Force close and reopen the app. For automated iPhone checks, wait for the old process to exit before launching or use CoreDevice. If an Instruments restart shows a blank screen, repeat from the Home Screen and record both results.
5. Background and resume the app from Today, Explore, and River detail.

## Today

1. Confirm the hero image loads and the first recommendation opens a river page.
2. Switch filters: Recommended, Closest, Score, Most certain.
3. With location denied, confirm Closest does not break the page.
4. With location allowed, confirm Closest uses drive-aware ordering.
5. Pull to refresh and confirm the page remains usable.
6. Save and unsave a river.

## Explore

1. Confirm the default view is the map.
2. Pan until several scores leave the screen, wait three seconds, and pan back. Compare the visible scores and location dot before and after switching to List and back at the same zoom. Repeat after zooming out.
3. Tap a route score. Check the highlight, both access pins and a single tray with no duplicate tooltip. Pan the score offscreen for three seconds and center the selected route. Verify the score and pins return on the first attempt. Repeat with a different route.
4. Expand the tray. Collapse it using Map and again by swiping down. Check that the route stays highlighted.
5. Open a route from the drawer.
6. Switch to list view and back to map view.
7. Search by river, route, town, and state.
8. Apply and clear filters.
9. Use nearest sorting with location allowed and denied.
10. Check the top and bottom safe areas. Map labels must stay clear of the clock and system icons on iPhone, and all controls must be reachable.

## Weekend

1. Confirm the weekend board loads.
2. Open a top weekend pick.
3. Review Lower commitment, Camping possible, and Watch list sections.
4. Save and unsave a weekend route.
5. Pull to refresh.

## River Detail

1. Open river details from Today, Explore, Weekend, and Saved.
2. Confirm hero summary is concise and structured.
3. Confirm route facts, logistics, hazards, access notes, and history sections render.
4. Use Save river.
5. Use Directions if present.
6. Navigate back without losing the previous tab state.

## Route alerts on iOS and Android

1. Use approved physical devices with installed preview builds or TestFlight on iOS. Record the build and operating system for each. Expo Go cannot verify this flow.
2. In an isolated test environment, open Route alerts and opt into Good or Strong. Accept notification permission and verify the saved state.
3. Follow the [isolated device check](river-alerts.md#isolated-device-check) for that device and route. Do not use a subscriber list. Obtain approval for each real test.
4. Record acceptance and receipt separately from seeing the notification. Tap it and verify the matching route and current conditions. Check foreground, background and cold start separately where authorized.
5. Repeat permission handling with notifications denied in device settings and verify a clear settings message. Leave untested combinations marked as such.

## Saved

1. Start with no saved rivers and confirm the empty state is clear.
2. Save a river from Today and confirm it appears in Saved.
3. Save a river from River detail and confirm it appears in Saved.
4. Remove a saved river and confirm the screen updates.
5. Kill and reopen the app and confirm saved rivers remain.

## More

1. Open the More tab.
2. Confirm safety guidance is readable.
3. Tap Email support and confirm the mail client opens.
4. Tap Send feedback, open the private feedback form, submit a note, and confirm the success state.
5. Confirm submitted feedback appears in Azure storage and the configured inbox notification arrives.
6. Reopen Send feedback, tap Rate PaddleToday on the choice screen, and confirm the correct store review page opens.
7. Tap Privacy and Terms links and confirm they open.
8. Run the API diagnostic and confirm success against production.

## Failure Checks

1. Disable network and launch the app.
2. Confirm Today, Explore, and Weekend show retryable error states.
3. Re-enable network and retry.
4. Deny location permission and confirm the app still works.
5. If photo/report submission is enabled, deny photo access and confirm the flow is graceful.
