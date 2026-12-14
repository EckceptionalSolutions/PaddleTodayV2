# Verified mobile route links

HTTPS links under `https://paddletoday.com/rivers/` are registered for Android App Links and iOS Universal Links. Expo Router's `+native-intent.tsx` maps the public plural route path to `/river/<slug>`, preserving query selections on cold and warm opens. Existing custom-scheme links remain supported. The website handoff panel remains available as a fallback.

## Website association

- `public/.well-known/apple-app-site-association`: Apple Team F73XS8FMPL (existing release configuration), bundle com.paddletoday.mobile.
- `public/.well-known/assetlinks.json`: package com.paddletoday.mobile; SHA-256 certificate recovered from the v2 signing block of the successful preview APK in GitHub Actions run 34305966299. This is public certificate metadata, not a private key.
- Play Store app-signing SHA-256 supplied by the owner: `89:27:EE:95:F5:5F:30:E3:26:7E:24:3C:2A:5A:56:6B:D3:59:89:A0:CE:5B:C0:37:F5:76:AD:F8:F6:6F:95:72`. Included alongside the preview certificate.
- The Firebase sign-in host also serves both files from `firebase-auth-hosting/.well-known/`. The app registers both hosts.

## Check public delivery

Run `node scripts/check-mobile-links.mjs` from the release checkout. This optional network check reads the public association files for both hosts and compares them with the checked-in JSON, Apple CDN responses and Google Digital Asset Links statements. It sends no trip links or app credentials. The offline tests run with `node --test scripts/check-mobile-links.test.mjs`.

Keep link acceptance open if the command exits nonzero. A website 200 can coincide with an Apple CDN 404 reporting an upstream 403. Record the affected host, source, status, response date and cache age. Compare the upstream failure time with edge challenges for that host and exact file. Review [Apple’s troubleshooting guidance](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links) before changing production rules.

After a correction, compare successful responses from distinct cache generations. Repeated reads of the same cached result provide one observation. A single successful check cannot establish recovery from intermittent failures.

## Verify approved installs

1. Compare the signed iOS associated domains and Android verified intent filters with the candidate configuration. On an approved Android device check both hosts with `adb shell pm get-app-links com.paddletoday.mobile`.
2. Open a route with selected landings and a synthetic shared trip from outside the app on cold and warm launches. Confirm the intended route and access pair. Check the website fallback without the app.
3. Verify sign-in returns to the intended trip, then relaunch offline and retry. Record device, OS, build, link type and result. Keep private links and tokens out of reports.

References: https://docs.expo.dev/linking/android-app-links/ , https://docs.expo.dev/linking/ios-universal-links/ , https://docs.expo.dev/router/advanced/native-intent/
