# API deployment experiment, December 16, 2026

Keep the current workflow in production. Trial a locally uploaded, read-only ZIP in an isolated Linux App Service with the same Node version, storage behavior and plan size. Upload and platform processing are the main targets. A switch requires evidence from a full deployment and rollback outside production.

## Current measurements

Seconds from successful App Service workflow steps. Deployment includes runner packaging, transfer, platform work and polling. The deployment logs exposed separate processing timestamps for two of these runs. Processing lasted 230.4 seconds in run 49839210074 and 201.8 seconds in run 49820299441. That interval includes work beyond extraction, so eliminating extraction cannot be counted as saving that entire interval.

| Run | Site build | Package | Verify | Deploy | Revision wait | Smoke |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 49846683287 | 56 | 12 | 6 | 276 | 84 | 3 |
| 49839210074 | 40 | 7 | 5 | 302 | 85 | 5 |
| 49831632018 | 58 | 11 | 7 | 300 | 84 | 7 |
| 49820299441 | 55 | 11 | 7 | 294 | 94 | 4 |
| 49809988052 | 39 | 7 | 5 | 303 | 84 | 5 |

Median deploy time was 300 seconds. Median revision wait was 84 seconds. The two most recent deployments used the smaller runtime dependency tree. Their timings overlap the earlier range.

## Local experiments

A Windows staging build at `4b96cd641` contained 15,742 files totaling 494,819,683 bytes. Both ZIPs used Python zipfile with relative paths and passed archive integrity checks.

| Deflate level | ZIP bytes | Compressed static file bytes |
| --- | ---: | ---: |
| 1 | 398,582,125 | 346,343,094 |
| 6 | 358,315,460 | 318,411,194 |

The level-six ZIP was about 10% smaller. Local file caching and antivirus make single-pass packing times unsuitable for predicting Linux runner performance. These Windows artifacts must stay local because the dependencies include platform-specific binaries.

Run `node scripts/benchmarks/compare-api-uploads.mjs PREVIOUS CURRENT` on two different staged directories produced by the API packaging steps. Between the local `abd39a65e` and `4b96cd641` builds, 10,189 files matched by path and SHA-256, covering 409,894,535 uncompressed bytes. Another 5,507 changed, 46 were added, and 46 were removed. Repeated content accounts for 80.8% of the compressed file data excluding ZIP headers. Generated HTML and asset names can change across builds. Never infer which files can be omitted from a deployment solely from their sizes.

The isolated verifier passed with filesystem writes denied for the server child under Node 24 on Windows. The temporary test harness launched that child with `--permission --allow-fs-read=* --allow-addons` and asserted that write permission was absent. This exercised static responses, health, synthetic snapshots, operations and exports. It cannot establish Linux ZIP mount compatibility or confirm persistence of authenticated writes.

## Decision and rollback

1. Compare an explicitly prepared level-six ZIP against current directory deployment using the same Linux build. Verify the extracted candidate with the existing package verifier. Keep native image processing, package isolation and all 9,839 static resource checks.
2. On an approved isolated target, compare standard extraction with a local mounted ZIP. [Microsoft's package guidance](https://learn.microsoft.com/en-us/azure/app-service/deploy-run-package) documents read-only content and a 1 GB ZIP limit. Verify target support and native library loading before timing. Run the existing checks and test synthetic feedback, route requests, contributions and trip storage in dedicated test containers. Local write fallbacks under the app directory would fail on a mounted package.
3. Run at least five comparable deployments per candidate. Compare end-to-end elapsed time including revision readiness. Require a repeatable decrease in median elapsed time, no new errors or stale revisions, working static fallback and successful rollback. Keep a copy of the known-good Linux artifact and the prior configuration. Restore both on the test target and verify its revision, readiness and write paths.
4. If mounting is unsuitable, investigate immutable versioned assets with a per-release manifest. Keep one-origin fallback until every asset and rollback path is accounted for. Never overlay only changed files without handling removed paths and atomic revision changes.

No infrastructure settings were modified. See also [App Service ZIP deployment](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip).
