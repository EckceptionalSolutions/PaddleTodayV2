# Installed mobile responsiveness audit

## Scope

The installed Android release predates the opt-in interaction timers. Android Activity Manager measures startup to first display. That can include a splash screen. It cannot establish how soon the user can use a river card. Keep OS timings separate from JavaScript and browser measurements.

| Source | Workload | Median | p95 |
| --- | --- | ---: | ---: |
| Physical Samsung SM-A146U1, Android 15, release 1.1.6 build 30 | First display | 338 ms | 491 ms |
| Android 14 emulator, release 1.1.8 build 33 | First display | 8,195 ms | 9,445 ms |
| Chromium, 420 fixed routes | Home search available | 659.6 ms | 660.4 ms |
| Chromium, 420 fixed routes | Search | 85.4 ms | 97.1 ms |
| Chromium, 420 fixed routes | Detail navigation | 129.3 ms | 177.1 ms |
| Chromium, 420 fixed routes | Access map | 77.4 ms | 78.4 ms |
| Chromium, 420 fixed routes | Mean scroll frame interval | 16.19 ms | 17.04 ms |

Each row summarizes five trials after warmup. The emulator had Android system stalls and is unsuitable as a release baseline. The Chromium run used the production web export of commit `4d107ba63` with local fixtures. Device rendering, network delays and native map tiles are outside that test.

## Physical frame observations

The first launch displayed a store prompt. Dismissed it and excluded that session. The subsequent controlled run used a warmup and five cold processes with existing app data. Android TotalTime values were 312, 333, 338, 375 and 491 ms. No app update or data reset was performed.

For each gesture, compared the app's Android `dumpsys gfxinfo com.paddletoday.mobile framestats` samples before and after input. Kept new, zero-flag frames. Durations run from IntendedVsync to FrameCompleted. A completion after FrameDeadline counts as late. Each window covers only the retained frame buffer. The four Home swipe windows reached its 120-frame cap, so earlier frames can be missing.

| Interaction | Frames retained | Late | Longest frame |
| --- | ---: | ---: | ---: |
| Four Home swipes | 480 | 0 | 13.1 ms |
| Open river card | 43 | 1 | 40.7 ms |
| Scroll details | 80 | 0 | 11.3 ms |
| First Access opening after launch | 15 | 4 | 571.3 ms |
| Four Access reopenings on the same river | 40 | 7 | 123.7 ms |

The four repeat maxima were 109.4, 84.7, 123.7 and 100.0 ms. Access is the clearest stall in this trace. Test a fresh map mount separately from repeat visits and compare the current internal build before attributing this to a code path. Frame durations cannot establish tap-to-content latency or the time to usable tiles. The phone ran an older release than the source under review.

## Priorities

1. Trace startup work before the first card. The root layout imports feedback and notification prompts before deciding whether either should appear. Keep launch links, background tracking registration, account isolation and notification response handling early.
2. Inspect card-to-detail navigation with a delayed response. Test whether a route already in the board can appear before a full detail download, including stale and offline states.
3. Compare scroll and map callbacks on the same physical device and build settings after each change. The Access callback can precede visible tiles. Use a separate check for geometry and tile presentation.

Follow the [measurement procedure](../../scripts/mobile-performance/README.md) on an internal timing build. Capture at least five complete launches per cache state. The reporter now counts each launch once and rejects incomplete samples. Report physical interactions separately before judging the proposed targets.
