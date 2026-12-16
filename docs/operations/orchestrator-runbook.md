# PaddleToday Operations Orchestrator

Run `npm run operations:tasks:check` to validate the [board](tasks.json), then `npm run operations:plan` to preview the next eligible work order. Only use `npm run operations:plan -- --record` to persist the plan. It writes the task board and [opportunity queue](route-opportunity-queue.json), and appends a [run](#run-history) even for an empty plan. Review the changes together.

For assignment and review, consult the [planner](../../scripts/operations-plan.ts), [role definitions](agent-roles.json) and [work policy](gate-policy.json). See the [daily workflow](workflow-runbook.md#queue-discipline) for schedule checks and no-work handling.

Each orchestrator pass follows these steps.

1. Reconciles the task board, run history, route requests, contributions, metrics, and GitHub Actions state.
2. Prioritizes user demand and scored-route saturation over speculative planning routes.
3. Selects a bounded work order under the deterministic WIP policy. Route-opportunity passes begin with a five-minute evidence triage; when implementation WIP is clear, up to three same-state candidates may be screened in one pass, with deep research limited to the strongest survivor and at most one route shipped.
4. Assigns the logical worker role needed for that work order.
5. Runs evidence, safety, independent-verification, test/build, and rollback gates before any merge recommendation.
6. Records the result in `docs/operations/tasks.json` and `docs/operations/runs.json`.

Each controller-led route pass respects route WIP, finishes Minnesota before expansion, and begins with a fast evidence screen. Up to three distinct same-state candidates may be screened in one bounded pass; decisive blockers are recorded immediately, while only the strongest survivor receives deep research. It may ship at most one fully evidenced route per pass; blocked candidates should not stop the pass. Every route package must include a gallery-image decision, camping/overnight evidence, practical safety information, canonical river-line geometry when needed, and a coordinate-near-river audit using the repository coordinate workflow. Sparse user feedback is expected; state saturation and high-confidence search coverage supply the baseline route pipeline.

The **PaddleToday Route Worker Supervisor** reviews worker runs and memory, repairs stale task lanes, distinguishes legitimate policy blocks from accidental no-work dead ends, and creates at most one next bounded ready task when the board is empty. It never clears active claims, overrides policy, or creates speculative route backlogs.

The orchestrator may prepare work automatically, but it must stop and ask for user judgment when a safety exception, policy change, saturation-rule change, or ambiguous product decision is required. It must never activate the paused route automations or create an unbounded planning backlog.

State selection uses the geographic frontier and gauge-network opportunity rather than the old scored-routes divided by scored-plus-planning ratio. Minnesota is the active focus (tier 0), followed by Wisconsin, Iowa, North Dakota, South Dakota, and Nebraska (tier 1), then Illinois and Michigan (tier 2), with more distant states held until the frontier advances. During migration, the route ratio remains visible as a diagnostic only. Within the active frontier tier, prioritize the smallest remaining disposition gap, then uncovered route-capable gauges, then unreviewed eligible gauges and stale dispositions. User demand may raise a bounded gauge or corridor task above that default ordering.

The unit of state-coverage work is one gauge or a small same-river gauge cluster. Every claimed review must end with a durable `covered`, `blocked`, `screened_out`, or `stale_or_unsupported` disposition, or remain explicitly `researching`; a well-evidenced no-route decision is useful completed research. `covered` requires a direct same-reach scored route and the full route package. `blocked` requires a precise blocker and retry condition and counts as reviewed but not covered. `screened_out` is a durable not-paddle-relevant decision. `stale_or_unsupported` is reserved for unreliable identity, telemetry, or provider support. Proxy-only relationships count as reviewed evidence but never as direct route coverage.

`routeReadiness` is the route-development label and must not be confused with the durable review disposition. Blocked gauges are subdivided into `candidate`, `research_needed`, `existing_route_gap`, or `deferred`. `candidate` means structural route-family or direct-corridor evidence already exists; `research_needed` means route discovery remains incomplete; `existing_route_gap` means an existing route or equivalent provider already represents the reach; and `deferred` means an explicit retry condition or materially new evidence is required. Covered, screened-out, stale, and unreviewed gauges map to `published`, `screened_out`, `unsupported`, and `unreviewed` respectively. Text inference must never move a gauge to `screened_out`.

Research completeness and saturation are separate. A state is research-complete only against a frozen, provider-wide inventory after every eligible gauge has a durable disposition. It enters route-coverage review while any route-capable gauge lacks direct scored coverage or an accepted blocker. Saturation still requires the existing route-package quality audit and a bounded fresh discovery sweep across distinct gauge/corridor families, with no candidate clearing the scored-route gates. New gauges, resumed telemetry, cleared blockers, new user demand, provider expansion, or lost direct coverage reopen the state.

## Run history

The `runs` array in `docs/operations/runs.json` holds the active tail in insertion order. The adjacent `archive` object identifies earlier chunks in order and carries the dashboard's latest run per kind, route cadence, 24-hour window and no-add streak. The API package needs only this working file. Historical timestamps can arrive out of order and run IDs can repeat.

- Append with `updateRunHistory(run)` from `scripts/lib/operations-history.ts`. At 1,256 records it moves the first 1,000 into an immutable UTF-8 JSON Lines file under `docs/operations/run-archive/`. Include new chunks and the updated working file together in the same commit. Preserve the existing archive metadata.
- Use `readAllRuns()` for a full audit or dossier. It checks SHA-256, record counts and time metadata before joining the chunks and active tail. The daily brief uses `readBriefRuns(now)` to skip chunks outside its seven-day window while retaining warnings about undated records.
- Run `npx vitest run scripts/lib/operations-history.test.ts` to check the entire ledger against the original migration digest and rebuild the dashboard indexes in memory. Restore damaged or missing chunks from Git. Do not replace the hash to silence a mismatch.
- A writer takes `runs.json.lock` and writes chunks before atomically replacing the working file. If a writer is interrupted, confirm the recorded process has stopped before clearing its stale lock. Check the active tail for the intended entry before retrying. The manifest determines which files belong to the ledger.

## Gauge-derived route opportunities

The planner builds opportunities from the [gauge review ledger](gauge-review-ledger.json). Routine runs consider eligible `researching` gauges marked `route_capable`. The [eligibility rules](../../src/lib/route-opportunities.ts) exclude durable no-add decisions, permanent blockers and other ineligible gaps. The planner sets `includeDurableRetries` to false, so a blocked review stays out of the routine queue. The queue is capped at five opportunities per state and twenty globally.

Each opportunity becomes a `route_research` task owned by `route-research`. The task is a request to close the listed evidence gap, not permission to publish a route. A worker must still supply named public endpoints, defensible coordinates, a product-supported live gauge and threshold, access/camping/safety/image decisions, geometry and overlap checks, independent verification, tests, build, and rollback evidence. When a gauge becomes covered or permanently screened out, its generated ready task is retired to `blocked` rather than reopened automatically.

Blocked frontier tasks remain visible for auditability but do not hold the geographic frontier open. Ready state-coverage work and ready route opportunities are ranked by frontier tier, so the planner cannot advance past unfinished gauge adjudication or let a distant route task jump ahead of the active frontier.
