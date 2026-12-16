# Dependency and dead code review, 16 December 2026

## What changed

- The root Azure Monitor distribution was unused. The API imports the separate exporter and OpenTelemetry SDK, both retained in the runtime package. Mobile uses its own query persister with the React Query persistence client. The unused async-storage persister adapter was removed. AsyncStorage itself stays.
- Six existing imports are now declared directly in their consuming workspaces. These cover the API contract, design tokens, Playwright, YAML, React Navigation elements and Expo config plugins. All already resolved in the lockfile.
- The root lockfile went from 2,137 to 2,010 package records. All 127 removed paths disappeared without new paths or changes to retained versions, integrity hashes or download locations. This measures the install graph. Bundle size and Azure savings were not measured.
- The unused photo URI wrapper and duplicate Rio Chama trip-detail projection had no tracked callers. The active projection remains in `src/data/river-trip-details.ts`.
- Draft sessions previously loaded account backup after writes, while account backup imported the session module for storage operations. Both now depend on a single draft store. Saves, deletion and restore still share the same per-key queue. Only local edits request backup.

## How to repeat the review

Run `npm run deps:check` from the root after a clean install. Madge checks for cycles in internal modules. It can report skipped external resolutions, so also run the type checks and build tests. Knip checks production dependencies and files. Its production globs need the trailing exclamation mark. The previous setup flagged 20 dependencies, including direct imports, while suppressing the unused mobile adapter.

Platform variants are entry points because Metro selects them at build time. Scripts are treated as potential entry points, and test fixtures can be reachable only through tests. The remaining dependency exceptions have specific owners.

- The direct `@firebase/app` version keeps the Firebase Auth module registry consistent. See `src/lib/firebase-web.ts`.
- The root web export test resolves Expo CLI from the mobile workspace. Mobile declares Expo.
- Mobile uses `expo-build-properties` in its base config, `expo-dev-client` for development builds and `@expo/ngrok` for optional tunnel mode.

All seven EXPO_PUBLIC names in the EAS profiles had mobile source references. No flag was removed. A filename search across tracked code, documentation and workflow files found two top-level script candidates without references. Keep `check-frontend-capacity.mjs` and `wait-for-frontend-release.mjs` available as manual operational checks until external callers and fallback use are ruled out. A static search cannot establish use outside the repository.
