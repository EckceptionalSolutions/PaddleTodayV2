# Production performance checks

Run `npm run build:app` followed by `node --import tsx scripts/benchmarks/production-performance.ts`. Full PR checks reuse the production build. Each run prints measurements and limits in the GitHub job summary. Guide-only checks skip this build.

| Workload | Initial local result | Merge limit |
| --- | ---: | ---: |
| Home Astro JavaScript, gzip bytes | 92,999 | 105,000 |
| Weekend Astro JavaScript, gzip bytes | 130,736 | 150,000 |
| Full mobile catalog, gzip bytes | 972,091 | 1,100,000 |
| Unchanged catalog refresh, gzip bytes | 6,336 | 8,000 |
| Packed conditions, JSON bytes | 102,252 | 120,000 |
| Packed conditions, gzip bytes | 5,617 | 7,000 |

The initial build used 2,523 routes. The limits allow about 13–26% growth. They apply to the total download even as the catalog expands. Investigate increases before raising a limit. Include before and after measurements and the reason for the added bytes in the PR when changing `scripts/lib/performance-budgets.ts`.

- Run `node scripts/benchmarks/measure-browser-bundles.mjs dist` to list chunks per page. The check follows literal static and dynamic imports from Astro script tags, counting each file once per page with gzip level six. It excludes inline scripts, computed imports and third-party resources.
- The catalog check exercises the local server handler and client reconstruction. An unchanged refresh must reuse all blocks. The summary workload uses the first 420 scored routes at a fixed July timestamp without gauge or weather observations. This isolates serialization changes from variations in live conditions. Both mobile workloads use gzip level four.
- The median of five warm catalog refreshes warns above 100 ms. It covers server processing through JSON serialization, excluding network and compression. Shared runner timing alone does not fail a PR. Missing or invalid measurements fail the check.
- See [mobile performance](../mobile-performance/README.md) for browser interaction checks and installed app measurements.
