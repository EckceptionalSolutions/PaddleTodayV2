# Fast Local Mobile Testing

For ordinary JavaScript, TypeScript and UI changes, run `npm run mobile:dev` from the repository root and use Fast Refresh. Reuse the running server across edits. Reserve [standalone APKs](mobile-eas-internal-build-runbook.md#5-create-internal-builds) for offline testing, packaging checks and release verification. Expo Go lacks the native Firebase and Google sign-in modules this app needs.

## One-time Android setup

1. Confirm `apps/mobile/firebase/google-services.json` and `apps/mobile/firebase/GoogleService-Info.plist` are present.
2. From the repository root, install dependencies if needed: `npm ci`.
3. Build the development client from `apps/mobile`:

   ```powershell
   cd apps/mobile
   npx eas-cli build --platform android --profile development
   ```

4. Install the Android development APK on a dedicated test device or emulator. The development client shares the Play app’s package name and signatures may differ. Keep the Play installation and its data intact. Preview and store APKs cannot load JavaScript from Metro.

Rebuild this client only after changing native dependencies, app config/plugins, Firebase native files, permissions, or other native settings.

## Daily edit and test loop

1. Put the phone and development PC on the same Wi-Fi network.
2. In `apps/mobile/.env.local` (ignored by Git), copy the development values from `apps/mobile/eas.json`. In particular, set `EXPO_PUBLIC_APP_ENV=development`, `EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED=1`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, and `EXPO_PUBLIC_FIREBASE_AUTH_LINK_DOMAIN`. Add `EXPO_PUBLIC_GOOGLE_IOS_SIGN_IN_ENABLED=1` when testing Google sign-in on iOS.
3. Start Metro from the repository root:

   ```powershell
   npm run mobile:dev
   ```

4. Open the installed PaddleToday development build and connect it to the server shown by Metro (scan its QR code if prompted).
5. Edit and save `.tsx`, `.ts`, or other JavaScript files. Fast Refresh sends the change to the open app. Press `r` in the Metro terminal to reload manually.

If the phone cannot reach Metro over Wi-Fi, stop the server and restart it from `apps/mobile` with `npm start -- --dev-client --tunnel`. If Metro serves stale code, restart from the root with `npm run mobile:dev -- --clear`.

## Copyable instruction for ChatGPT

Paste this at the start of a mobile UI task:

> Use an Android emulator or test device with the Expo development build installed. For JavaScript, TypeScript, and UI changes, use the local Expo dev server and Fast Refresh instead of building a new APK. Make the code change, run `npm run mobile:typecheck` and relevant mobile tests, then start or reuse Metro from the root with `npm run mobile:dev`. Tell me when Metro is ready so I can open PaddleToday’s development build on the phone. The phone and PC are on the same Wi-Fi. Do not start an EAS build for JavaScript-only changes. Rebuild with `npx eas-cli build --platform android --profile development` only if the change affects native dependencies, app config/plugins, Firebase native files, permissions, or other native settings. The development profile uses the live API unless configured otherwise; account backup tests can change my real cloud data.

## API choice

The development EAS profile points at `https://paddletoday.com`. Setting `EXPO_PUBLIC_API_BASE_URL=https://paddletoday.com` in `.env.local` keeps that behavior; account backup tests then use the live API and the signed-in account’s cloud data.

For a local API instead, remove `EXPO_PUBLIC_API_BASE_URL` from `.env.local`, then set the public `PUBLIC_FIREBASE_PROJECT_ID` in the root ignored `.env.local` and run `npm run api:local` from the repository root in a second terminal. The mobile app resolves the local API through Metro on port `4322`. The local API verifies signed Firebase tokens using the project’s public certificates, skips privileged revocation lookups, and stores local data in ignored files. It reads only the public project ID from `.env.local`; production still requires Firebase Admin credentials. Account deletion and privileged readiness checks remain unavailable without those credentials.

For the full workflow, see [Mobile EAS Internal Build Runbook](mobile-eas-internal-build-runbook.md). Expo’s [development build guide](https://docs.expo.dev/develop/development-builds/introduction/) explains the dev client, and the [Expo CLI guide](https://docs.expo.dev/more/expo-cli/) documents `--dev-client`, LAN, and tunnel modes.

## Appearance and store links

Under **More → Appearance**, choose **System**, **Light**, or **Dark**. System is
the default and follows device changes while the app is open. The choice is saved
on this device; if storage fails, the app keeps the current session usable and
shows a retry message. Theme palettes and cached styles live in
`apps/mobile/src/theme`. Screens and sheets use `useAppTheme` and
`useThemedStyles` so changing appearance preserves their current state.

Native builds include `expo-system-ui` and automatic interface style support.
Rebuild the native app to include these changes; verify system changes, keyboards,
date pickers, map colors, and status/navigation bars on iOS and Android. Run
`npm run test:mobile:web:export -- tests/mobile-web/appearance.spec.ts` for the
browser checks, alongside `npm run mobile:typecheck` and
`npm run test --workspace @paddletoday/mobile`.

For the mobile web download prompt, set `PUBLIC_APPLE_APP_ID` or `PUBLIC_APP_STORE_URL` for iOS, and optionally set `PUBLIC_PLAY_STORE_URL` for Android. Android defaults to the `com.paddletoday.mobile` Play Store package URL.

The mobile app uses the native store review API for automatic review prompts. The public iOS App Store URL and Android package URL are configured in `apps/mobile/app.config.base.json`; `EXPO_PUBLIC_APP_STORE_URL` or `PUBLIC_APP_STORE_URL` can override the iOS URL for a build.
On mobile web, the review action sends Android browsers to Google Play and iPhone/iPad browsers to the App Store. Desktop or unknown browsers are shown a two-store chooser.
