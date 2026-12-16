# Paddle Today

Paddle Today helps paddlers decide where and when to paddle using gauge readings, weather, access details, and the quality of the evidence for each route. The Astro website and Expo mobile app use the same Node API.

## Local development

From the repository root, use the Node version in `.nvmrc` and run:

```sh
npm ci
npm run doctor
npm run dev:all
```

Open the URL printed by the launcher. It starts the website and local API together. For port overrides, preview builds, and troubleshooting, see [local development](docs/local-development.md). If Windows native bindings are missing, follow the [Windows install instructions](docs/local-development.md#windows-dependencies). For the Expo development client, see [mobile setup](docs/mobile-local-development.md).

For operating procedures, release checklists, and evidence by topic, use the [documentation index](docs/README.md). Find maintenance and research commands in the [script guide](scripts/README.md).

## Where to make a change

| Area | Start here | Focused check from the repo root |
| --- | --- | --- |
| Website pages, components, and browser interactions | [Pages](src/pages), [components](src/components), [browser script sources](src/scripts), [web map guide](docs/web-map-maintenance.md) | For map interactions, run `npm run test:maps` with the website [built or running](docs/local-development.md#verification-and-preview). |
| Mobile screens and behavior | [Expo routes](apps/mobile/app), [mobile implementation](apps/mobile/src), [device setup](docs/mobile-local-development.md) | `npm run mobile:typecheck` and `npm run test --workspace @paddletoday/mobile` |
| API endpoints and scoring | [HTTP handlers](src/server), [domain logic](src/lib), [gauge sources](docs/source-adapters.md) | Run the affected Vitest file, e.g. `npx vitest run src/lib/rivers.test.ts`. |
| Shared web and mobile behavior | [Shared packages](packages), [maintainability roadmap](docs/dry-maintainability-roadmap.md) | For the API contract, run `npm test --workspace @paddletoday/api-contract`. |
| River catalog, access points, and publication | [Route data](src/data), [route requirements](docs/route-addition-requirements.md) | `npm run routes:audit` |
| Hosting, snapshot worker, and CI | [Infrastructure](infra), [GitHub workflows](.github/workflows), [publication handoff](docs/operations/publication-handoff.md) | `npx vitest run scripts/lib/merged-deployments.test.ts scripts/lib/snapshot-execution.test.ts` for handoff changes |
| Operations and task board | [Workflow runbook](docs/operations/workflow-runbook.md), [task board](docs/operations/tasks.json) | `npm run operations:tasks:check` |

Use `npm run verify` for the test suites and production build. Pull requests that edit only the listed development guides get a short documentation check. Other changes also run the route safety, operations evidence, test, build, and rollback checks. See [verification and preview](docs/local-development.md#verification-and-preview).

Keep disposable downloads, screenshots, and one-off script output under the ignored `tmp/` directory. The tracked root `tmp-summary.json` supplies a historical snapshot fixture and local fallback.

## Production deployment

Cloudflare serves the website and proxies API requests to Azure App Service. A scheduled Azure Container Apps Job writes river snapshots to Blob Storage. The frontend workflow retains its historical Azure filename, and the Cloudflare packager reads `staticwebapp.config.json` for routes and headers.

- [Deployment checks and CI recovery](docs/operations/deployment-workflow.md)
- [Mobile store release checklist](docs/mobile-store-release-checklist.md)
- [Account and trip release guide](docs/trip-features-release-setup.md)
- [Runtime configuration and readiness checks](docs/deployment-readiness.md)
- [Snapshot worker schedule and recovery](docs/azure-container-apps-snapshots.md)
- [Frontend recovery](docs/operations/deployment-workflow.md#frontend)
- [Request and feedback settings](docs/route-requests.md) and [contribution moderation](docs/route-contributions.md)
