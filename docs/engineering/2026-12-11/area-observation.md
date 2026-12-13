# Checking area notification coverage locally

The default audit covers route thresholds. Add `--include-area` for one combined measure across route thresholds, Today and Weekend. Use a closed, private export and the corresponding 32-byte binary evidence key stored outside it. Use the catalog revision and scoring model from the observation period.

```sh
node --import tsx scripts/audit-alert-publications.ts ./private-export 2026-12-05T00:00:00Z 168 2026-12-12T00:10:00Z --include-area ../private/area.key ../private/pins.json
```

Supply the same [external pins and paired captures](observe-alert-generation.md#signed-source-captures) used by the observer. Missing pins allow diagnostics only and return exit 1. Missing or mismatched signatures make the combined rate unknown, even for a disabled configuration or zero recipients. Wait through minute 07 of the hour following the final slot.

## Observation inputs

The observer is a provider-free local library. It does not read production settings, schedule jobs, mutate subscriptions, send notifications or prove delivery.

1. Keep the publication inventory, independent threshold audience and raw source data used by the [threshold audit](notification-followup.md).
2. At the independent export boundary, capture the effective area setting, all active area members with their prior attempts and recent threshold push history, and the Weekend board for the acknowledged commit. Use `areaProof(commit, enabled, active, weekend, key)` from `src/lib/area-shadow.ts` and store the result at `areaProofKey(commit.generated)` in the observation store. Supply the original active members separately to the observer. Keep private IDs, locations, histories and key material out of reports and source control. An observer signing its own assumptions cannot verify its inputs.
3. Run the pinned `observe-alert-generation.ts` command for every generation while current. It checks threshold and both enabled area modes against the same signed acquisition pair. Preserve the original signed inputs, checkpoints and archived Weekend board. A missing Weekend board cannot establish a successful Weekend check. An enabled empty roster still needs verified checks. A signed disabled setting requires only the threshold check.
4. Reconcile after the producer closes the slots. The slowest required mode determines each generation’s ten-minute result from write start. Missing configuration or proof leaves combined coverage unknown. Invalid, missing and late checks remain visible. The command returns a nonzero exit status for issues, an incomplete observation, insufficient coverage or invalid input. Examine individual issues even when the numerical target is met.

## Rehearsal and rollback

Run `node node_modules/vitest/vitest.mjs run src/lib/area-shadow.test.ts src/lib/area-notification-evaluator.test.ts src/lib/area-notification-delivery.test.ts`. The synthetic week covers 336 publications and removes four Weekend checkpoints. Combined coverage drops to 98.81% while threshold and Today remain at 100%. Candidate counts reflect point-in-time eligibility. They do not predict actual deliveries, cooldown changes or provider failures.

For rollback, stop local observation and retain the evidence under restricted access. Restore the evaluator and its extracted rules together. Preserve all route restrictions and push holds when integrating with later changes. No production integration or secret provisioning is included.
