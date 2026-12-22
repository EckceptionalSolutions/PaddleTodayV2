# Mobile account service setup

Use this guide to configure native authentication and private account storage. For website flags, release evidence and the two-account device checks, see [Account and trip releases](trip-features-release-setup.md). The [September sync design](archive/2026-09/mobile-accounts-backup-sync-plan.md) records the original backup, conflict and recovery requirements.

## Backend settings

Configure these on the Node API service, separately for development, preview, and production:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: server-only JSON credentials from the Firebase project used by the mobile app. Restrict the service account to Firebase Authentication administration. Store it in the hosting provider's secret store.
- `ACCOUNT_DATA_CONTAINER_SAS_URL`: a dedicated private Azure Blob container SAS that can read, create, update, delete and list blobs (`rcwdl`). Use HTTPS and store it only in the backend secret store; never put it in mobile app configuration or logs.

The private `account-data` container backs the `paddletodayapi` App Service. The previous credential expired on December 22, 2026 at 11:29:59 UTC. Authenticated account requests returned HTTP 503 while anonymous probes still returned the expected 401. The replacement observed on December 22 expires on March 22, 2027 at 14:30 UTC. Check the current expiry in App Service before rotation. API deployments warn within 30 days of expiry. Verify rotation with an authenticated test account and check that the deletion scan can list its queue.

The dedicated `paddletoday-api-auth@paddletoday-9933a.iam.gserviceaccount.com` service account has the **Firebase Authentication Admin** role (`roles/firebaseauth.admin`), and its JSON key is configured in Azure's `FIREBASE_SERVICE_ACCOUNT_JSON` app setting. Keep the key only in Azure's secret-backed app settings; do not put it in GitHub Actions secrets, the repository, EAS, or chat. Delete the downloaded local key file after confirming the service is working, and rotate the Firebase key according to your chosen policy.

The API rejects requests without a valid Firebase ID token. Production fails closed if either setting is missing. Local development uses `.local/account-data` only when Firebase Admin credentials are configured. Never point development at the production account container.

Suggested Azure container policy:

- Private container access; no anonymous blob reads.
- SAS limited to the account-data container and the operations above.
- HTTPS-only, short rotation window, and alert on unusual reads/deletions.
- Separate account-data access from route intake, alert, and public snapshot containers.
- Enable protected operational backups and restrict restore access to designated operators.
- Set a defined recovery-copy retention window before launch and reflect that exact window in the published privacy policy and deletion help.

## Firebase project

1. Use one dedicated Firebase project per environment, separate from analytics where practical.
2. Register iOS bundle ID `com.paddletoday.mobile` and Android package `com.paddletoday.mobile`.
3. Google and email-link sign-in are enabled in Firebase Authentication. Apple Sign in and Facebook are deferred. Keep provider secrets and signing keys in a secret manager.
4. Add the matching `GoogleService-Info.plist` and `google-services.json` to `apps/mobile/firebase/` for native builds. Do not commit these files unless the repository's existing Firebase config policy explicitly permits it.
5. Firebase Hosting now serves the app-link association files from `https://paddletoday-9933a.web.app` and the Firebase Auth domain alias. The root `firebase.json` and `.firebaserc` deploy only `firebase-auth-hosting/`. To redeploy after changing the files, run from the repository root:

   ```sh
   npx firebase-tools deploy --only hosting --project paddletoday-9933a
   ```

   This serves only the Firebase Hosting app-link association files on `paddletoday-9933a.firebaseapp.com`; it does not replace the PaddleToday website, whose custom domain is hosted elsewhere. The app's current build profiles use this default Firebase Hosting link domain. `paddletoday.com` is authorized for the continue URL and its existing `/auth/callback` association.
6. Configure email-link sender name, verified sending domain, SPF/DKIM, neutral sign-in copy, and delivery monitoring. Set a service-side quota and abuse controls. Verify that mobile links use the Firebase Hosting link domain and current Firebase Auth SDKs; older email-link implementations based on Firebase Dynamic Links stopped working after 2025-08-25.
7. Configure Google OAuth IDs and Play signing SHA fingerprints. Google and email-link providers are enabled, but confirm OAuth client IDs and Play signing SHA fingerprints against release builds. Apple Sign in and Facebook/Meta provider setup are deferred.
8. Confirm `FIREBASE_SERVICE_ACCOUNT_JSON` remains configured and its project ID matches the client Firebase project. After deploying the account API, verify the public `/api/account` route returns an authentication-required response to requests without a token rather than 404 or 503.

The Firebase Web API key used by native Firebase configuration is an app identifier, not an Admin secret. It must never be used as proof of identity; the Node API authorizes requests using verified ID tokens.

## Mobile build settings

The checked-in [EAS build profiles](../apps/mobile/eas.json) enable native account sign-in in development, preview and production. Check the selected profile for Google sign-in on iOS and the Firebase email-link domain. Follow [Firebase setup](mobile-firebase-setup.md) to register signing identities and verify both sign-in paths on the intended build. Expo Go cannot exercise these native flows. Keep Firebase Admin credentials out of the mobile bundle.

Create fresh iOS and Android development builds after changing native plugins, entitlements, URL schemes, associated domains, or Facebook configuration. Expo hot reload does not apply native changes.

Email links use Firebase Hosting's `/__/auth/links` path to open the mobile app and return through `https://paddletoday.com/auth/callback`. Publish valid association files for both domains and configure the Firebase Auth link domain. The Firebase provider requires the Email/Password provider switch to remain enabled alongside the email-link switch, but the app only offers passwordless links (no password form, password reset, or password support flow).

## Launch checks

- Confirm Firebase Auth and API use the same project and provider identities.
- Verify the backend denies missing, malformed, expired, revoked, and wrong-project tokens.
- Verify that the account container is private. Confirm that the API credential can list the `account-deletions/` prefix without displaying blob names or credentials. A successful account read alone does not verify this permission.
- When trip maintenance is enabled, check for an `[account-deletion] checkpoint` at startup and on the next five-minute scan. A separate trip maintenance completion does not confirm this scan. If the scan reports `missing-list-permission`, arrange an authorized rotation of the private account container SAS with list permission. Restoring access can resume previously requested deletions. Investigate any remaining retry or failure counts.
- Test account deletion after recent authentication and confirm both the Firebase user and cloud document are removed.
- Confirm provider callbacks open the app from both a cold start and an already-running app.
- Confirm passwordless email links expire safely, are single-use, and do not expose action codes or email addresses in logs.
- Confirm no account endpoint response is stored by a CDN or shared HTTP cache.
- Complete the physical-device two-account and two-device migration/sync tests before production sign-up.
