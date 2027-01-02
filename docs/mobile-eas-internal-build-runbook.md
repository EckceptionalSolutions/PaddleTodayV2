# Mobile EAS Internal Build Runbook

Goal: produce one installable iOS internal build and one installable Android internal build for MVP QA.

This runbook assumes the mobile app is in `apps/mobile` and uses the Expo/EAS config already in the repo.

For quick UI iteration without rebuilding each time, use [Fast Local Mobile Testing](mobile-local-development.md).

## 1. Local Preflight

Run from the repo root:

```sh
npm run mobile:typecheck
npm run mobile:release-check
npm run mobile:api-smoke
```

Expected:

- TypeScript passes.
- Release readiness checks pass.
- Production API smoke checks pass against `https://paddletoday.com`.

Regenerate icon assets only if the source brand mark changed:

```sh
npm run mobile:generate-icons
```

## 2. Install And Authenticate EAS

Run from the repo root:

```sh
npx eas-cli --version
npx eas-cli login
npx eas-cli whoami
```

Expected:

- `npx eas --version` satisfies `>= 16.0.0`.
- `npx eas whoami` shows the PaddleToday Expo account or a user with access to it.

If the app is not linked to an EAS project yet:

```sh
cd apps/mobile
npx eas-cli init
```

Use the PaddleToday account/project. Do not create the project under a personal account unless that is the intended long-term owner.

If you are using the repo-pinned EAS CLI, this root script verifies the same login state:

```sh
npm run mobile:eas:whoami
```

## 3. Configure EAS Secrets

Required before Android Explore map builds can render Google Maps:

```sh
cd apps/mobile
npx eas-cli env:create --scope project --name GOOGLE_MAPS_ANDROID_API_KEY --value "<Google Maps Android API key>" --visibility sensitive --environment preview
```

Use `--environment production` as well before production Android builds. Do not use secret visibility for this key because Expo needs to read it while resolving `android.config.googleMaps.apiKey`; the key is embedded in the Android app and should be protected with Google Cloud Android app restrictions.

Required before Firebase Analytics and Crashlytics can work in preview/production builds:

- Add `apps/mobile/firebase/GoogleService-Info.plist`.
- Add `apps/mobile/firebase/google-services.json`.

Both files come from the Firebase Console after adding iOS and Android apps for `com.paddletoday.mobile`.

## 4. Configure Credentials

Run:

```sh
cd apps/mobile
npx eas-cli credentials
```

Recommended MVP path:

- Let EAS manage Android keystore credentials.
- Let EAS manage iOS distribution credentials if the Apple Developer account is ready.
- Use bundle/package identifiers already in `apps/mobile/app.json`:
  - iOS: `com.paddletoday.mobile`
  - Android: `com.paddletoday.mobile`

Do not change bundle identifiers after the first store records/builds are created unless you intentionally want a different app identity.

## 5. Create Internal Builds

For UI edits, use [Fast Refresh](mobile-local-development.md) with a development client. When a standalone APK is needed, select **Paddle Today Android Preview Build** under GitHub Actions and choose the profile for the device. Use `adb shell getprop ro.product.cpu.abilist` to check compatibility.

| Profile | Use for | Android architectures |
| --- | --- | --- |
| `preview-fast` (workflow default) | ARM64 phones | arm64-v8a |
| `preview-emulator` | x86-64 emulators | x86_64 |
| `preview` | Mixed devices or universal QA | All defaults |

The single-architecture profiles inherit preview signing and release optimization. The workflow checks the APK’s native libraries before upload. Production keeps all default architectures.

To measure cache reuse, run the same profile twice from the same commit. Wait for the first job to finish saving caches before starting the second. Compare the workflow duration, Gradle’s `BUILD SUCCESSFUL` duration and task counts, and the per-run `ccache --show-stats` hits. Gradle task reuse is separate from native compiler hits.

Android internal APK via EAS (replace `preview` with the desired profile):

```sh
cd apps/mobile
npx eas-cli build --platform android --profile preview
```

iOS internal build:

```sh
cd apps/mobile
npx eas-cli build --platform ios --profile preview
```

Expected:

- Android preview produces an installable APK.
- iOS preview produces an internal distribution build. Device UDIDs may be required unless using TestFlight later.
- Both builds use `EXPO_PUBLIC_API_BASE_URL=https://paddletoday.com`.
- Both builds use `EXPO_PUBLIC_APP_ENV=preview`.

## 6. Install And Smoke Test

Install the candidate and follow the [native QA plan](mobile-native-qa-plan.md). Confirm the API origin and build profile in the installed app. Record results against the [store release checklist](mobile-store-release-checklist.md).

## 7. Test a store build

For an Android App Bundle and the Google Play internal track, follow [Google Play Console operations](google-play-console-ops.md). For a signed iOS build and TestFlight upload, follow [App Store Connect operations](app-store-connect-ops.md). A preview install and a processed store upload are separate verification steps.

## 8. Evidence To Capture

For each internal build, record:

- EAS build URL.
- Platform and profile.
- Native app version/build number.
- Device or simulator used.
- API diagnostic result.
- Observability status from More tab.
- Any failed QA item from `docs/mobile-native-qa-plan.md`.

Store the notes in the release checklist or a dated QA note before moving to public submission.
