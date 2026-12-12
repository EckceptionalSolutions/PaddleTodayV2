# Guest plans during sign-in

A guest can save several plans before signing in. Both the route preparation sheet and Trips editor append the plans to a device queue. Each save receives a distinct trip ID. Saving a route bookmark does not create a plan.

## Ownership and recovery

1. Serialize guest saves and imports inside this JavaScript process. Preserve unreadable state and surface the error to the caller. Never replace it with an empty queue.
2. Merge the legacy single guest entry by ID. Bind unclaimed entries to the first account performing the import and persist those claims together before removing the legacy copy. Do not infer identity from the route or the contents of a note.
3. Create each trip, queued mutation and temporary guest import receipt in one account repository write. A retry cannot replace an existing edit, duplicate a queued change or recreate a trip after its deletion syncs. The receipt is local to the account and contains only the guest trip ID.
4. Remove the claimed queue entries after successful import. Only then retire the receipts. A failed cleanup can be retried on another activation. Stop using an obsolete repository on an account change.
5. Normal sign-out removes the departing account's imported copies. Unimported claims stay bound to that account. Explicit account deletion also clears that account's unfinished claims. Leave unrelated and unclaimed records alone.

## Limits and release checks

A guest plan has no authenticated owner until a durable claim. A legacy entry surviving a failed cleanup in an earlier version may lack enough evidence to infer earlier ownership. A repeated deliberate save receives another ID. The queue does not coordinate concurrent processes. A new save arriving during activation may need another activation. A failed storage read can still interrupt import. Sign-out outside the normal pending-work check can remove unsynced device changes.

Run `npm run test --workspace @paddletoday/mobile -- src/lib/guest-trip-plans.test.ts` and `npm run test:mobile:web:export -- prepare-trip shared-trip-entry saved-trip-drafts`. Exercise a legacy entry plus another save. Interrupt cleanup and retry under both the same and another test account. Check an edited plan and a synchronized deletion after restarting. Verify that a bookmark stays separate, an invalid queue survives and deleting one test account leaves other pending plans untouched.

Before release repeat the checks on installed iOS and Android builds with approved accounts and controlled offline, low-storage, relaunch and sign-out cases. Verify queue cleanup after native authentication and behavior when sign-in is cancelled. Browser navigation to sign-in alone cannot prove account migration.

## Rollback

If imports fail, suspend automatic import while retaining the queue, legacy record and account-local receipts. Restore a compatible reader and verify ownership before retrying. Downgrading to a single-slot reader hides queued plans. Never flatten a queue into the legacy slot, reassign a claimed plan, log plan contents or clear all guest data to resolve a failed import.
