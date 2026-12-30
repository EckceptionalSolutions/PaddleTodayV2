# Mobile performance checks

The operations gate runs this suite on pull requests affecting mobile, shared packages, the root dependency manifests, the benchmark or its test setup. A manual gate run also runs it. Each failure blocks auto-merge. Inspect the step summary and the mobile-performance artifact for per-sample milliseconds, medians, nearest-rank p95 and limits.

## Exported app and ranking

After installing dependencies and Playwright Chromium, set `MOBILE_PERFORMANCE=1` and run `node scripts/test-mobile-web-export.mjs performance.spec.ts`. The harness serves a local Expo production export in Chromium at 390 × 844, stubs the API and skips onboarding. Each iteration gets a fresh browser context. One warmup is discarded and five measured iterations follow. Startup ends at the Home search button. Search ends at the matching row, navigation at the Access tab, and the Access measurement requires geometry, a launch selector and a map marker. Scroll frame time is the average interval for 20 frames of programmatic scrolling. These are browser interaction times including locator and frame delays. They do not measure native map drawing or physical touch latency.

The same report measures production Home logic in an isolated Node process on 420 nearby routes. The board sample covers travel context, snapshot, eligibility, default picks and Skip selection. Mode samples isolate ranking on prepared rows. Nine timed batches follow three warmups.

The initial reference uses local medians for the recorded revision. Both the multiplier and the minimum increase must be exceeded to fail. Headroom accommodates differences between the development machine and hosted runners. Set `MOBILE_BENCHMARK_BASELINE` to a previous compatible JSON report to compare a release. Review the raw samples and rerun on the same host before accepting a new reference. Do not automatically replace it after a regression.

## Native Android and iOS interactions

Set `EXPO_PUBLIC_NATIVE_TIMINGS=1` when bundling an internal QA build. Leave it unset for public releases. Capture the app's console output locally (Android ReactNativeJS logcat or iOS device console). Keep only lines containing `[paddle-timing]`. No timing is uploaded by the harness.

After onboarding, use the same device, network and location for five or more cold launches. Start each run on Home with nearby routes. Drag the vertical list, tap a route card, then tap Access and wait for the section. On Android, time opening the interactive map separately. Exclude blocked launches and background interruptions. Separate cold and warm data caches. Save only the tagged lines for this build and pipe the file to the reporter, for example

```sh
node scripts/mobile-performance/native-log.mjs android pixel7-api34 42 warm < timings.log
node scripts/mobile-performance/native-log.mjs ios iphone15-ios18 42 warm < timings.log
```

Use a model and OS label without device identifiers. Use the final argument to label the data cache as `warm` or `cold`. Omission gives a separate `unspecified` profile. Begin capture before launching. Each Home event starts a new run. Only the first sample of each interaction counts in each run. The v2 report rejects partial runs and requires at least five complete runs and stores only timings and build metadata under `.local/mobile-performance/`. Set `MOBILE_BENCHMARK_BASELINE` to compare against a previous run on the same profile and cache state. The v1 reports pooled gestures and cannot be compared directly with v2.

Home measures JS entry to first route card layout. Detail measures a Home card press to the route header layout. Android v3 measures the Access tab press to section layout. Its interactive map mounts automatically after a brief preview. Record time to visible tiles separately. Keep this result separate from Android v2 and iOS, which time the native map ready callback. Neither measurement confirms tile or geometry completion. The scroll metrics summarize the next 20 JS frame intervals after drag starts. They cannot measure GPU frame delivery. Use OS launch measurements separately.

## Installed Android app

For a single USB-connected QA phone, unlock it and start with PaddleToday closed and no trip in progress. Run `node scripts/mobile-performance/android.mjs --physical-qa`. Keep the device idle. The harness checks for active services before each trial and only asks Android to retire the app after it is in the background. It refuses an already-running process on the first launch. It never clears app data. Results use a separate phone suite and filename. Review the build and OS before comparing.

Run `node scripts/mobile-performance/android.mjs emulator-5554` with the serial of an unlocked, idle QA emulator. It stops and cold-starts **only the installed PaddleToday app** six times, omitting one warmup. Do not use it during a trip or recording. Android Activity Manager TotalTime measures launch to first display. It excludes subsequent data loading. A blocked or warm launch invalidates the run.

The first run records a baseline under `.local/mobile-performance/android-<build>.json`. For a later build on the same emulator, set `MOBILE_BENCHMARK_BASELINE` to the saved report before running. A median increase exceeding both 35% and 300 ms fails. Compare the recorded installed version and build. The checkout revision identifies the harness only.
