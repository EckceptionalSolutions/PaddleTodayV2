# Local development

Run `npm run doctor` to check the Node minimum, installed tools against the lockfile,
Windows native bindings, configuration-file presence, default ports, and GitHub CLI
authentication. Missing GitHub access is a warning because local browsing does not
need it. Missing or mismatched build dependencies produce a nonzero exit. The doctor
does not install anything or print environment values. It verifies configuration
presence, not the validity of cloud credentials or the availability of live providers.

Run `npm run dev:all` to start the frontend and API together. By default it uses API
port 4322 and considers frontend ports 4321, 4323, then 4324. It prefers a matching
healthy Astro frontend over starting a second one on a free port. A matching frontend
must serve the Vite client and proxy the selected PaddleToday API's health identity.
Unrelated occupied ports are left alone. Explicit ports never fall back silently.

```powershell
npm.cmd run dev:all
npm.cmd run dev:all -- --check
npm.cmd run dev:all -- --api-port 4432 --web-port 4431
npm.cmd run dev:all -- --api-port 4432 --web-port 4431 --smoke
```

`--check` only inspects dependencies and ports. `--smoke` starts any needed services,
verifies the frontend-to-API health request, and stops the services it started. Normal
startup runs until Ctrl+C. An owned service failure stops its owned companion and
returns a failure; reused processes are never stopped. Logs for newly started
services are written to `.local/dev/session-<timestamp>-<pid>.log`. Existing services
retain their original logs. The preparation scripts print to the current terminal.

The launcher loads `.env`, then `.env.local`, with existing shell variables taking
precedence. Its child services use loopback hosts and a local API proxy. Optional
Azure storage, telemetry, and notification settings are needed only for those
features; the command does not provision them. The API does not automatically restart
after server-code edits; restart the launcher for those changes. Astro handles
frontend updates while running.

Astro is started through its installed programmatic API so the launcher owns the
process even in environments where the Astro CLI defaults to a background daemon.
Each started frontend uses separate caches under `.local/dev/`.

## Windows dependencies

Stop this project's dev servers before reinstalling dependencies: a running native
module can prevent npm from replacing its files. Use `npm ci` to retain locked
versions. If the doctor reports missing Windows bindings after a clean install,
check the effective npm target with `npm config get os`. For example, a user-level
`os=linux` setting installs Linux binaries on a Windows host. From this checkout
on Windows x64, run:

```powershell
npm.cmd ci --os=win32 --cpu=x64 --include=optional
npm.cmd run doctor
```

The flags apply to that install only. If a binding is still missing, check the
version in its parent package's optional dependencies.
Native-load checks run in a subprocess so a faulty binding cannot crash the doctor.

## Task board

Run `npm run operations:tasks:check` to validate the board without changing it.
The planner and full operations gatekeeper also enforce the schema. Schedulable
records need an ID, title, kind, summary, lane, owner, priority, and evidence references.
Duplicate IDs and contradictory statuses fail validation. Historical `done` lanes
remain supported.

`npm run operations:tasks:check -- --normalize-terminal-lanes` copies an explicit
legacy `completed` or `done` status into a missing terminal lane. It does not infer
completion from prose or create ready work. Backups are saved under `.local/task-board/`.
Future dates remain visible as warnings. An ambiguous ready/completed record can be
held in `blocked` with its original status, reconciliation reason, and exact retry
condition preserved. See `docs/operations/workflow-follow-up-2026-09-06.md` for this
cleanup's evidence.

## Verification and preview

A pull request that only edits existing files in the [guide list](operations/gate-policy.json)
gets a dependency-free check. CI checks the diff for conflict markers and whitespace
errors and reads each changed guide as nonempty UTF-8 text. Look for the paths and
result in the job summary or the `guide-verification` artifact. Run `git diff --check`
for unstaged edits or `git diff --cached --check` for staged edits before pushing.

Changes to code, workflow definitions, route evidence, and files under
`docs/operations/` take the full gate. Adding, renaming, or deleting a guide also
takes the full gate. To request full verification for any branch, run
**Operations gates** manually in GitHub Actions.

For a complete test and production-build pass, run `npm run verify`. It runs the
existing test checks followed by `build:app`, so type checking runs once. Standalone
`npm test` and `npm run build` retain their existing checks. Use
`npm run operations:verify` when evidence, safety, and rollback gates are also required.

For focused verification, `npm run test:workspaces` runs the root and all shared
package/mobile unit suites. `npm run typecheck` includes runtime TypeScript under
`src`, route data, shared packages, mobile, and generated-data checks;
`npm run typecheck:runtime` checks just the runtime TypeScript. These commands do
not run browser interaction tests.

Run `npm run test:mobile:web` for the mobile browser suite. It starts Expo on port
8082 and uses mocked API responses in Chromium. To run one flow, use
`npm run test:mobile:web -- tests/mobile-web/saved-notes.spec.ts`.
Native permission prompts, camera, calendar, and device sharing still need device
verification. For website recovery checks, build first if no local site is running,
then run `npx playwright test tests/visual/favorites-recovery.spec.ts`; the website
harness reuses port 4323 or starts the built preview there.

Run `npm run operations:brief` for an actionable operations summary. It reads local
reports and recent GitHub Actions runs using the authenticated `gh` CLI, writes
`.local/operations/daily-brief.md` and `.json`, and remembers task lanes for the next
comparison. It flags stale or missing evidence, repeated no-work runs, and CI
failures. It does not refresh sources or modify route data or the shared task board.
See [the workflow runbook](operations/workflow-runbook.md) for scheduled reporting.
Run `npm run operations:ci:triage` for the latest CI failure diagnosis; see
[deployment checks and recovery](operations/deployment-workflow.md).

For a one-origin preview of the built app, run `npm run preview`. That serves the built `dist/` files and the `/api` endpoints from the same Node process on `4321`.

If the Astro dev server is already using `4321`, run `npm run preview:local` instead. That serves the same one-origin runtime on `4323`.

For deployment-style startup after a build, run `npm run start`. The Node server respects `PORT` or `CANOE_API_PORT`.
