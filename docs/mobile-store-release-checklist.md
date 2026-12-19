# Mobile store release checklist

Use this checklist for each Android or iOS candidate. Record its commit, Expo profile, build ID, store track, device and test results in the release record.

## Identify the build

Read the version and build numbers from the checked-out candidate. From the repository root:

```sh
node -e "const {expo}=require('./apps/mobile/app.config.base.json'); console.log(expo.version, expo.ios.buildNumber, expo.android.versionCode)"
```

Check these values against the installed binary and store upload. Confirm the bundle/package identifiers, API origin, Firebase files, permissions and enabled features for the selected profile. [App configuration](../apps/mobile/app.config.js) · [Build profiles](../apps/mobile/eas.json)

## Build and verify

For iOS, inspect the signed IPA’s main `Payload/*.app/Info.plist` before upload. Record `DTSDKName` (iphoneos27.x or later), `DTXcode` (2700 or later), `MinimumOSVersion` and the scene delegate in `UIApplicationSceneManifest`. The archived 1.1.13 build 52 still uses SDK 26.0. Test a cold launch on iOS 27, then open a shared route, sign-in link and notification with the app closed and running. Check background recording and resume. Repeat startup on an earlier supported OS. [Apple submission requirements](https://developer.apple.com/app-store/submitting/) · [Expo build images and scene support](https://docs.expo.dev/build-reference/infrastructure/)

For Android, run `android analyze --analysis=optimization <candidate.aab>` with the [Android CLI](https://developer.android.com/google/play/vitals/code-optimization). Record the uncompressed DEX size and all three R8 scores. Investigate missing metadata or optimization, shrinking or obfuscation below 25% before upload. Retain the signed bundle with its embedded mapping for crash reports. Check the new version code in Android vitals after upload.

Before testing installed links, run `node scripts/check-mobile-links.mjs` from the repository root. Save the eight public results with the build record. Follow the [link verification procedure](mobile-verified-links.md) for mismatches, cached failures and device checks.

1. Run the [local preflight and internal build procedure](mobile-eas-internal-build-runbook.md). The release checker covers repository configuration, required assets, native dependency patches and documentation. Verify EAS access, signing credentials and the actual install separately.
2. Use the [native QA plan](mobile-native-qa-plan.md) on a clean install without Metro. Exercise navigation from each tab, map gestures, back/deep links, safe areas, startup, background/resume, denied permissions and poor connectivity. Record the platform and build for each result.
3. Test route reports with a photo, alert email delivery and nearby push receipt handling on the intended environment. Check account, trip and private data flows when enabled. Verify Analytics and Crashlytics identify the candidate. [Notifications](mobile-area-notifications-runbook.md) · [Account and trip checks](trip-features-release-setup.md) · [Firebase setup](mobile-firebase-setup.md) · [Diagnostics triage](firebase-diagnostics-ops.md)

## Prepare the listing

- Review the icon, splash screen, screenshots, release notes, support and marketing URLs for the actual candidate and supported phone/tablet sizes. [Listing copy](mobile-store-listing-draft.md) · [Metadata decisions](mobile-store-metadata-decisions.md) · [Screenshot plan](mobile-store-screenshot-plan.md)
- Reconcile location, notifications, photo use and account deletion with the build, public privacy policy and terms. Verify store category, rating, Apple privacy labels and Google Data Safety answers in their respective consoles. [Privacy worksheet](mobile-store-privacy-worksheet.md) · [Category and rating](mobile-store-category-content-rating.md)
- Confirm tester access, install the exact TestFlight or Play internal build, and record the outcome before promotion. Use the platform guide for submission and feedback. [App Store Connect](app-store-connect-ops.md) · [Google Play Console](google-play-console-ops.md) · [Support triage](mobile-support-triage.md)
