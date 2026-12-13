# Android shared-link validation

The first Android 14 emulator run opened the right plan in ten fresh and ten returning launches. Two separate checks still failed. The task in Recents contained the synthetic view token in its root intent. Replacing one link with another during Welcome issued two lookups for the newer trip. Reproducing with an in-memory relay also showed that Android could terminate the receiving process before delivering the launch intent.

## Handoff

A short-lived Android activity receives the app scheme and HTTPS trip links. The existing launcher, river links, Expo development scheme and separate verified account callbacks keep their original filters. The receiver has its own task affinity, is excluded from Recents and finishes after forwarding to the launcher. It does not forward caller extras, flags or the original intent.

The launcher receives only an opaque identifier and authenticated ciphertext. A single one-use AES-GCM key in app-private storage excluded from backup bridges process recreation. A later link overwrites the slot. Consumption checks the identifier and elapsed time, rejects a key older than one minute and removes the key before handing the URI to the existing parser. If delivery never occurs, that small file can remain until the next handoff or app data removal. The normal 15-minute pending-trip expiry and server authorization checks still apply. Do not log raw intents, links, task dumps or credentials.

This addresses app task history. The link still exists at its origin, in Android's initial delivery and transiently in app memory. It cannot revoke a URL in a browser, link source, previously installed build or unrelated task. Do not treat a missing token in a sampled diagnostic as proof of universal redaction.

## Release checks

Use a disposable emulator, synthetic invitations and a loopback API. Disable production diagnostics, authentication and live notifications. Rebuild native code after applying the Expo plugin. A web export or JavaScript update alone cannot replace an Android activity.

1. Prebuild twice. Confirm one receiver and no duplicate trip filters. Verify that launcher, river, auth and development links retain their handlers.
2. Alternate package-targeted HTTPS, double-slash and triple-slash app links with query and fragment credentials. Run ten fresh and ten returning opens. For each, require one lookup and check the exact title, landing pair, launch, next-day return, time zone and meeting stop on screen.
3. Replace the link while Welcome is open. Require no lookup before continuing, one for the latest plan afterward and none for the previous plan. Background the app, end the process and resume from the launcher during Welcome. Check the destination again.
4. Inspect recent tasks and logs locally for a synthetic marker after delivery, recording only counts. Check denied, offline, retry and revoked links, larger text and the signed-out invitation path.
5. Test real domain selection, the supported Android versions, account sign-in and iOS separately before release. The emulator alone does not validate these paths.

If routing regresses, pause distribution, revert this change and rebuild the app. A rollback reintroduces the known history and duplicate-lookup risks. Keep shared links on the tested web path until a corrected native build is verified.

Android references include [activity attributes](https://developer.android.com/guide/topics/manifest/activity-element), [task removal](https://developer.android.com/reference/android/app/Activity#finishAndRemoveTask()), [cryptography guidance](https://developer.android.com/privacy-and-security/cryptography) and [backup-excluded storage](https://developer.android.com/reference/android/content/Context#getNoBackupFilesDir()).
