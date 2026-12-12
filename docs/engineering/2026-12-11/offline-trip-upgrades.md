# Offline trip upgrades

The mobile app can open old offline trips without a server or a new catalog download. A stored route ID can survive a withdrawal, and a corrected landing may keep the old ID. Apply current review decisions when listing, opening, downloading, updating and retrying a packet. Never use a saved status flag as evidence.

| Decision | What remains available |
|---|---|
| Withdrawn route, blocked pair, obsolete landing or navigation landmark | Original trip identity, personal schedule, notes, draft updates and removal. Hide route guidance, sharing, directions and geometry retry. A new verified download can replace an obsolete landing. |
| Unverified section in a route family | Separate access and full-route reference with the warning. Hide selected measurements and selected outline. Include the warning in a shared plan. |
| Mileage conflict | Keep access information and hazard notes. Omit conflicting logistics, selected miles and travel time. Include the warning in a shared plan. |
| Other legacy packets | Revalidate the saved time label. An open bound, missing measurement or unknown duration does not support a numeric range. Recompute older bounded times using reviewed full mileage and the stored selected miles. Preserve newer estimates derived from access markers. |

## Maintenance and acceptance

- The mobile package includes the same two small withdrawal and distance lists as the route catalog. The Metro watch folder and EAS archive exceptions must agree. No other root source files are needed by the app.
- Run `node --import tsx scripts/generate-offline-access.ts` after changing access roles, distance markers or continuity. Review the generated diff. The compact file covers full-route restrictions, navigation landmarks, excluded turnarounds and exceptions to a plain mileage label. A partially verified network with several valid paths needs explicit review. Revisit the two Penobscot name, mileage and coordinate checks after any further landing change.
- Run `node node_modules/vitest/vitest.mjs run src/lib/offline-trip-review.test.ts`, `npm run test --workspace @paddletoday/mobile -- src/lib/offline-trips.test.ts` and `npm run test:mobile:web:export -- offline-trip`. The catalog test compares every ordered pair against current planning rules. Keep withdrawals and corrected landings in the final build. Verify both native bundles and installed upgrades separately.
- Cache schema 4 expires earlier query caches on upgrade. Paddlers may need a connection to reload cached discovery data. Explicit offline trip downloads and local drafts have separate keys. The app preserves the old packet on read, and updating notes does not save the display-only review projection over the underlying packet.
- A device sees only the review decisions bundled in its installed version. Test updating an older installation with preloaded trips in airplane mode before release. Verify saved notes, corrected timings, access warnings, copy removal, a corrected download and screen reader output. Previously shared files, unupgraded apps and live provider data are outside this check.

## Rollback

No live operation is required for local verification. Preserve offline packets and draft keys. Keep withdrawal lists and the offline review guard when reverting an unrelated change. Older clients can reopen unsupported directions and estimates. If the guard fails, restrict affected copies to personal notes until a corrected version is verified. Do not roll back to an unguarded reader or restore an outdated query cache.
