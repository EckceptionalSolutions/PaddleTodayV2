import { readOperationsResource } from './operations-resource';
import { resolve } from 'node:path';

export type GaugeReviewStatus =
  | 'unreviewed'
  | 'researching'
  | 'covered'
  | 'blocked'
  | 'screened_out'
  | 'stale_or_unsupported';

export type GaugeEligibility = 'unknown' | 'route_capable' | 'not_paddle_relevant';
export type GaugeRelationship = 'none' | 'direct' | 'proxy' | 'mixed';
export type GaugeRouteReadiness =
  | 'unreviewed'
  | 'published'
  | 'candidate'
  | 'implementation_ready'
  | 'research_needed'
  | 'existing_route_gap'
  | 'deferred'
  | 'screened_out'
  | 'unsupported';

export interface GaugeInventoryEntry {
  key: string;
  provider: 'usgs' | 'mn_dnr' | 'nwps' | 'co_dwr';
  siteId: string;
  siteName: string;
  homeState: string;
  coverageStates: string[];
  availableMetrics: Array<'discharge_cfs' | 'gage_height_ft'>;
  source: 'route_inventory' | 'saturation_audit' | 'provider_inventory';
  lastObservationAt?: string;
}

export interface GaugeInventoryArtifact {
  version: number;
  inventoryId: string;
  generatedAt: string;
  scope: 'known_evidence_seed' | 'provider_baseline';
  statesBaselined: string[];
  gauges: GaugeInventoryEntry[];
}

export interface GaugeReviewEntry {
  key: string;
  status: GaugeReviewStatus;
  routeReadiness: GaugeRouteReadiness;
  eligibility: GaugeEligibility;
  relationship: GaugeRelationship;
  checkedAt: string | null;
  decisionReason: string;
  decisionSource: 'derived_route_inventory' | 'saturation_audit' | 'manual' | 'manual_gauge_review' | 'manual_route_worker_review' | 'manual_route_worker_no_add';
  routeSlugs: string[];
  scoredRouteSlugs: string[];
  routeFamilies: string[];
  blockers: string[];
  evidence: string[];
}

const existingRouteGapPattern = /provider-equivalent to (?:(?:a|the) )?covered|provider-equivalent same-reach scored|same-reach scored route already exists|existing scored route uses equivalent|already represented by (?:a |the )?scored|already powers the scored|exact corridor is already represented|corresponds to existing scored routes|co-located [^.]{0,80}existing scored|existing route packages already carry|gauge integration task/i;
const deferredPattern = /retry only (?:if|when|with)|materially new evidence|public access (?:is )?prohibited|private-only access|permit prohibition/i;

/**
 * Adds a practical route-development label without discarding the durable gauge
 * review disposition. The classification is intentionally conservative: only
 * structural route evidence promotes a blocked gauge to candidate, and a gauge
 * is never screened out by text inference alone.
 */
export function classifyGaugeRouteReadiness(
  review: Omit<GaugeReviewEntry, 'routeReadiness'> | GaugeReviewEntry,
): GaugeRouteReadiness {
  if ('routeReadiness' in review && review.routeReadiness === 'implementation_ready') return 'implementation_ready';
  if (review.status === 'covered') return 'published';
  if (review.status === 'screened_out') return 'screened_out';
  if (review.status === 'stale_or_unsupported') return 'unsupported';
  if (review.status === 'unreviewed') return 'unreviewed';
  if (review.status === 'researching') return 'research_needed';

  const reviewText = [...review.blockers, review.decisionReason].join(' ');
  if (existingRouteGapPattern.test(reviewText)) return 'existing_route_gap';
  if (deferredPattern.test(reviewText)) return 'deferred';
  if (
    review.routeSlugs.length > 0
    || review.routeFamilies.length > 0
    || review.relationship === 'direct'
    || review.relationship === 'mixed'
    || (review.relationship as string) === 'corridor_gauge'
  ) {
    return 'candidate';
  }
  return 'research_needed';
}

export interface GaugeReviewLedgerArtifact {
  version: number;
  updatedAt: string;
  reviews: GaugeReviewEntry[];
}

export interface StateGaugeCoverage {
  stateId: string;
  inventoryId: string;
  baselineComplete: boolean;
  knownGaugeCount: number;
  eligibleGaugeCount: number;
  reviewedGaugeCount: number;
  unreviewedGaugeCount: number;
  coveredGaugeCount: number;
  blockedGaugeCount: number;
  screenedOutGaugeCount: number;
  staleGaugeCount: number;
  routeCapableGaugeCount: number;
  uncoveredRouteCapableGaugeCount: number;
  /** Route-capable gauges still needing research, excluding accepted blockers. */
  unresolvedRouteCapableGaugeCount?: number;
  reviewCoveragePercent: number;
  routeCoveragePercent: number;
  routeFamilyCount: number;
}

const finalReviewStatuses = new Set<GaugeReviewStatus>([
  'covered',
  'blocked',
  'screened_out',
  'stale_or_unsupported',
]);

export function loadGaugeCoverageArtifacts(root = process.cwd()) {
  const operationsDir = resolve(root, 'docs/operations');
  const inventory = JSON.parse(readOperationsResource(resolve(operationsDir, 'gauge-inventory.json'))) as GaugeInventoryArtifact;
  const ledger = JSON.parse(readOperationsResource(resolve(operationsDir, 'gauge-review-ledger.json'))) as GaugeReviewLedgerArtifact;
  const issues = validateGaugeCoverageArtifacts(inventory, ledger);
  if (issues.length > 0) {
    throw new Error(`Gauge coverage artifacts are invalid:\n${issues.join('\n')}`);
  }
  return { inventory, ledger };
}

export function validateGaugeCoverageArtifacts(
  inventory: GaugeInventoryArtifact,
  ledger: GaugeReviewLedgerArtifact,
) {
  const issues: string[] = [];
  if (inventory.version !== 1) issues.push('Gauge inventory version must be 1.');
  if (ledger.version !== 1) issues.push('Gauge review ledger version must be 1.');
  if (!inventory.inventoryId.trim()) issues.push('Gauge inventory must have an inventoryId.');

  const inventoryKeys = new Set<string>();
  for (const gauge of inventory.gauges) {
    if (gauge.key !== `${gauge.provider}:${gauge.siteId}`) {
      issues.push(`Gauge ${gauge.key} does not match provider and siteId.`);
    }
    if (inventoryKeys.has(gauge.key)) issues.push(`Duplicate gauge inventory key: ${gauge.key}.`);
    inventoryKeys.add(gauge.key);
    if (gauge.coverageStates.length === 0) issues.push(`Gauge ${gauge.key} has no coverage state.`);
  }

  const reviewKeys = new Set<string>();
  for (const review of ledger.reviews) {
    if (reviewKeys.has(review.key)) issues.push(`Duplicate gauge review key: ${review.key}.`);
    reviewKeys.add(review.key);
    if (!inventoryKeys.has(review.key)) issues.push(`Gauge review ${review.key} is absent from the inventory.`);
    if (review.status === 'covered' && review.scoredRouteSlugs.length === 0) {
      issues.push(`Covered gauge ${review.key} has no scored route.`);
    }
    if (review.status !== 'covered' && review.scoredRouteSlugs.length > 0) {
      issues.push(`Gauge ${review.key} has a scored direct route but is not marked covered.`);
    }
    if (review.status === 'screened_out' && review.eligibility !== 'not_paddle_relevant') {
      issues.push(`Screened-out gauge ${review.key} must be marked not_paddle_relevant.`);
    }
    if (!review.routeReadiness) {
      issues.push(`Gauge review ${review.key} has no route-readiness classification.`);
    }
    if (review.status === 'covered' && review.routeReadiness !== 'published') {
      issues.push(`Covered gauge ${review.key} must have published route readiness.`);
    }
    if (review.status === 'screened_out' && review.routeReadiness !== 'screened_out') {
      issues.push(`Screened-out gauge ${review.key} must have screened-out route readiness.`);
    }
  }

  for (const key of inventoryKeys) {
    if (!reviewKeys.has(key)) issues.push(`Gauge inventory entry ${key} has no review row.`);
  }
  return issues;
}

export function computeStateGaugeCoverage(
  stateId: string,
  inventory: GaugeInventoryArtifact,
  ledger: GaugeReviewLedgerArtifact,
): StateGaugeCoverage {
  return createGaugeCoverageIndex(inventory, ledger).coverage(stateId);
}

function summarizeState(
  stateId: string,
  inventory: GaugeInventoryArtifact,
  gauges: GaugeInventoryEntry[],
  reviewsByKey: ReadonlyMap<string, GaugeReviewEntry>,
): StateGaugeCoverage {
  const reviews = gauges.map((gauge) => reviewsByKey.get(gauge.key)).filter((review): review is GaugeReviewEntry => Boolean(review));
  const eligible = reviews.filter((review) => review.eligibility !== 'not_paddle_relevant');
  const reviewed = eligible.filter((review) => finalReviewStatuses.has(review.status));
  const routeCapable = reviews.filter((review) => review.eligibility === 'route_capable');
  const covered = routeCapable.filter((review) => review.status === 'covered');
  const routeFamilies = new Set(covered.flatMap((review) => review.routeFamilies));

  return {
    stateId,
    inventoryId: inventory.inventoryId,
    baselineComplete: inventory.statesBaselined.includes(stateId),
    knownGaugeCount: gauges.length,
    eligibleGaugeCount: eligible.length,
    reviewedGaugeCount: reviewed.length,
    unreviewedGaugeCount: Math.max(0, eligible.length - reviewed.length),
    coveredGaugeCount: covered.length,
    blockedGaugeCount: reviews.filter((review) => review.status === 'blocked').length,
    screenedOutGaugeCount: reviews.filter((review) => review.status === 'screened_out').length,
    staleGaugeCount: reviews.filter((review) => review.status === 'stale_or_unsupported').length,
    routeCapableGaugeCount: routeCapable.length,
    uncoveredRouteCapableGaugeCount: routeCapable.filter((review) => review.status !== 'covered').length,
    unresolvedRouteCapableGaugeCount: routeCapable.filter((review) => ['unreviewed', 'researching'].includes(review.status)).length,
    reviewCoveragePercent: eligible.length === 0 ? 0 : Math.round((reviewed.length / eligible.length) * 100),
    routeCoveragePercent: routeCapable.length === 0 ? 0 : Math.round((covered.length / routeCapable.length) * 100),
    routeFamilyCount: routeFamilies.size,
  };
}

export function gaugeResearchStatus(
  coverage: StateGaugeCoverage,
  saturation: string,
  discoveryComplete = false,
) {
  if (!coverage.baselineComplete) return 'gauge_baseline_pending';
  if (coverage.eligibleGaugeCount > 0 && coverage.reviewedGaugeCount === 0) return 'inventory_ready';
  if (coverage.unreviewedGaugeCount > 0) return 'gauge_review_in_progress';
  if ((coverage.unresolvedRouteCapableGaugeCount ?? coverage.uncoveredRouteCapableGaugeCount) > 0) return 'route_coverage_review';
  if (!discoveryComplete) return 'discovery_sweep_required';
  if (saturation === 'saturated' || saturation === 'provisionally_saturated') return 'saturated';
  return 'research_complete';
}

export function gaugeResearchPriorityScore(coverage: StateGaugeCoverage, saturation: string, discoveryComplete = false) {
  const status = gaugeResearchStatus(coverage, saturation, discoveryComplete);
  if (status === 'saturated') return -1;
  const baselinePenalty = coverage.baselineComplete ? 0 : 1_000_000;
  return baselinePenalty
    + (coverage.unresolvedRouteCapableGaugeCount ?? coverage.uncoveredRouteCapableGaugeCount) * 3_000
    + coverage.unreviewedGaugeCount * 2_000
    + coverage.staleGaugeCount * 1_000
    + coverage.knownGaugeCount;
}

export function selectGaugeReviewCandidates(
  stateId: string,
  inventory: GaugeInventoryArtifact,
  ledger: GaugeReviewLedgerArtifact,
  limit = 5,
) {
  return createGaugeCoverageIndex(inventory, ledger).candidates(stateId, limit);
}

function orderedCandidates(gauges: GaugeInventoryEntry[], reviewsByKey: ReadonlyMap<string, GaugeReviewEntry>) {
  return gauges
    .map((gauge) => ({ gauge, review: reviewsByKey.get(gauge.key) }))
    .filter((row): row is { gauge: GaugeInventoryEntry; review: GaugeReviewEntry } => (
      Boolean(row.review) && (row.review?.status === 'unreviewed' || row.review?.status === 'researching')
    ))
    .sort((left, right) => {
      const leftResearching = left.review.status === 'researching' ? 1 : 0;
      const rightResearching = right.review.status === 'researching' ? 1 : 0;
      const leftRouteEvidence = left.review.routeSlugs.length > 0 ? 1 : 0;
      const rightRouteEvidence = right.review.routeSlugs.length > 0 ? 1 : 0;
      return rightResearching - leftResearching
        || rightRouteEvidence - leftRouteEvidence
        || left.gauge.siteName.localeCompare(right.gauge.siteName)
        || left.gauge.key.localeCompare(right.gauge.key);
    });
}

// Build once per inventory/ledger pair. The dashboard loads immutable artifacts
// per process, while command-line consumers build a fresh index on each run.
export function createGaugeCoverageIndex(inventory: GaugeInventoryArtifact, ledger: GaugeReviewLedgerArtifact) {
  const reviewsByKey = new Map(ledger.reviews.map(review => [review.key, review]));
  const byState = new Map<string, GaugeInventoryEntry[]>();
  for (const gauge of inventory.gauges) {
    // A shared gauge contributes once to each covered state.
    for (const state of new Set(gauge.coverageStates)) {
      const gauges = byState.get(state);
      if (gauges) gauges.push(gauge);
      else byState.set(state, [gauge]);
    }
  }
  const summaries = new Map<string, StateGaugeCoverage>();
  const queues = new Map<string, ReturnType<typeof orderedCandidates>>();
  return {
    coverage(stateId: string) {
      let summary = summaries.get(stateId);
      if (!summary) {
        summary = summarizeState(stateId, inventory, byState.get(stateId) ?? [], reviewsByKey);
        summaries.set(stateId, summary);
      }
      return { ...summary };
    },
    candidates(stateId: string, limit = 5) {
      let queue = queues.get(stateId);
      if (!queue) {
        queue = orderedCandidates(byState.get(stateId) ?? [], reviewsByKey);
        queues.set(stateId, queue);
      }
      return queue.slice(0, Math.max(0, limit));
    },
  };
}
