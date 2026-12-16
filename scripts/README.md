# PaddleToday scripts

Run commands from the repository root. Prefer the npm names in [package.json](../package.json) for routine work. Older audit reports sometimes refer to a file at the root of `scripts/`. Its filename stays the same in the directory below.

| Task | Start here | What changes |
| --- | --- | --- |
| Build, run and publish | [Development and operations](../README.md), [publication](publication/), [workflows](../.github/workflows/) | Top-level entry points include CI, deployment, release and alert commands. Check the workflow before running one locally. |
| Maintain a checkout or assets | [maintenance](maintenance/) | Includes read-only audits, asset rewrites and trip storage cleanup. |
| Investigate coverage | [research](research/) | Evidence collection can call providers and write caches, review queues or reports. |
| Measure performance | [benchmarks](benchmarks/), [mobile performance](mobile-performance/README.md) | Some benchmarks overwrite dated reports. Use a separate checkout for historical replays. |
| Reproduce a past rollout | [historical](historical/) | Fixed expansion targets write progress reports. |
| Change data layout or apply a one-time correction | [migrations](migrations/) | Can rewrite source files, ledger data or registry contents. Inspect inputs before running. |
| Reuse code or data | [lib](lib/), [curated geometry](data/canonical-geometry/) | Helpers, fixtures and tests support the entry points. |

## Routine maintenance

- `node scripts/maintenance/audit-worktrees.mjs --github --json` lists merge evidence and local holds. Refresh `origin/main` first. Omit `--github` for local Git only. Check active processes, links and ignored files before removing any checkout.
- `npm run photos:audit` reports photo coverage. `npm run gallery:audit` previews image optimization. `npm run gallery:optimize` writes optimized images.
- `generate-route-share-cards.mjs` and `refresh-canonical-geometry-coverage.ts` regenerate assets and coverage files. `preview-desktop-fixtures.ts` serves local UI fixtures after a build.
- **`npm run trips:maintenance` modifies the configured storage.** It repairs indexes, processes deletions and cleans up photos. Confirm the target before running it.

## Research

| Question | Command or file under `scripts/research/` |
| --- | --- |
| What routes are in the current catalog? | `npm run routes:report:universe` |
| Where should coverage expand? | `npm run routes:leads:gather`, `npm run routes:inventory:virginia`, `npm run routes:inventory:new-jersey`, `npm run routes:audit:minnesota-saturation` |
| What evidence supports a proposed coordinate? | Use `npm run routes:audit:coordinates:authoritative-evidence`, `npm run routes:audit:coordinates:osm-evidence` or `npm run routes:audit:coordinates:candidate-hydrography`. Review the output before changing route records. |
| How do stored conditions score? | `node --import tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAIL_DIRECTORY REPORT.json [PRIOR_CHECKOUT]` |
| Do access, time, outfitter and Explore listings agree? | `audit-gpx-downloads.ts`, `audit-paddle-estimates.ts`, `audit-river-outfitters.ts`, `check-explore-coverage.mjs` |
| How are route discovery and outreach performing? | `audit-search-console-urls.mjs`, `report-starter-campaign.ts`, `npm run routes:report:corridor-funnel` |

### Coordinate evidence

The [authoritative provider report](../docs/route-coordinate-authoritative-evidence.json.gz) contains the complete JSON compressed with gzip. The [reader](lib/coordinate-evidence.ts) handles decompression for registry, suggestion and status commands. Older audit records refer to the uncompressed filename. Use a gzip reader or run this from the root for a local copy without fetching providers.

```sh
node -e "const fs=require('node:fs');fs.mkdirSync('tmp',{recursive:true});fs.writeFileSync('tmp/coordinate-evidence.json',require('node:zlib').gunzipSync(fs.readFileSync('docs/route-coordinate-authoritative-evidence.json.gz')),{flag:'wx'})"
```

## Benchmarks and historical work

The geometry cache and runtime benchmarks accept an output filename. The API package and browser bundle measurements take the build directory first. The Explore profiler needs a local site. Check both photo benchmarks for fixed report paths before replaying them.

`npm run operations:lower-48-expansion` and its `-40` and `-50` variants reproduce specific expansion targets. Use the route universe report for a current inventory.

The migration directory contains the route data split, the New York Moose and Pony Pasture geometry corrections, the North Carolina gauge sweep and snapshot registry consolidation. The registry script writes a local plan by default. Its `--apply` flag imports images into Azure. The other scripts can rewrite files on invocation.

## Moving a script

Keep npm command names stable. Update imports, subprocess paths, workflow filters and runnable examples. Run `npx vitest run scripts/lib/script-layout.test.ts scripts/lib/deployment-inputs.test.ts` to check entry points and their local imports without executing maintenance or migration jobs.
