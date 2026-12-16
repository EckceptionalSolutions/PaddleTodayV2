import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { deploymentSource, dispatchMergedDeployments, githubClient, matchesDeploymentPaths, matchingHandoffs, observeHandoff, productionWorkflows, waitForDeployments } from '../publication/merged-deployments.mjs';

const repository = 'owner/repo', tested = 'a'.repeat(40), merged = 'b'.repeat(40), old = 'c'.repeat(40), newer = 'd'.repeat(40);
const names = productionWorkflows.map(file => parse(fs.readFileSync(`.github/workflows/${file}`, 'utf8')).name);
it('requires stored rosters and attempts both evaluations while preserving failure and receipt reconciliation', () => {
  const workflow = parse(fs.readFileSync('.github/workflows/river-alerts.yml', 'utf8'));
  const steps = workflow.jobs.evaluate_alerts.steps;
  const evaluation = steps.find((step: any) => step.run?.includes('npm run alerts:evaluate')).run;
  expect(evaluation).toContain('export RIVER_ALERTS_REQUIRE_ROSTER=true');
  expect(evaluation).toContain('npm run alerts:evaluate || threshold_status=$?');
  expect(evaluation).toContain('npm run area-notifications:evaluate || area_status=$?');
  expect(evaluation).toContain('if [ "$threshold_status" -ne 0 ] || [ "$area_status" -ne 0 ]; then');
  expect(steps.find((step: any) => step.run?.includes('npm run alerts:reconcile-push')).if).toContain('always()');
});

function fixture(options: any = {}) {
  const writes: any[] = [], reports: any[] = [], reads: string[] = []; let mainReads = 0;
  const target = options.newer ? newer : merged;
  const pr = { number: 110, state: options.unmerged ? 'open' : 'closed', merged_at: options.unmerged ? null : '2026-10-21T00:30:00Z',
    head: { sha: options.changedHead ? newer : tested, repo: { full_name: repository } }, base: { ref: 'main', repo: { full_name: repository } } };
  const run = (index: number, revision: string, status = 'completed', conclusion: string | null = 'success') => ({ id: 500 + index, display_title: `${names[index]} · ${revision} · deploy`, status, conclusion, html_url: `https://github.com/${repository}/actions/runs/${500 + index}` });
  const api = async (path: string, body?: any): Promise<any> => {
    if (path === '/graphql') {
      reads.push(path); expect(body.variables).toEqual({ owner: 'owner', name: 'repo', number: 110 });
      return { data: { repository: { pullRequest: { merged: true, headRefOid: options.badMergeHead ? newer : tested, baseRefName: 'main', mergeCommit: options.missingMerge ? null : { oid: merged } } } } };
    }
    if (body) { writes.push({ path, body }); if (options.unknownDispatch) throw new Error('Observation timeout after POST'); return { workflow_run_id: 900 + writes.length, html_url: `https://github.com/${repository}/actions/runs/${900 + writes.length}` }; }
    reads.push(path);
    if (path === '/actions/runs/100') return { name: 'Operations gates', event: 'pull_request', status: 'completed', conclusion: options.badGate ? 'failure' : 'success', head_sha: tested, head_repository: { full_name: options.fork ? 'someone/fork' : repository }, pull_requests: [] };
    if (path === '') return { default_branch: 'main' };
    if (path.startsWith(`/commits/${tested}/pulls`)) return [{ ...pr, head: { ...pr.head, sha: tested } }];
    if (path === '/pulls/110') return pr;
    if (path === '/commits/main') return { sha: options.advanceDuringPlan && ++mainReads > 1 ? newer : target, commit: { committer: { date: '2026-10-21T00:30:00Z' } } };
    if (path === `/compare/${merged}...${newer}`) return { status: options.diverged ? 'diverged' : 'ahead' };
    if (path.startsWith('/compare/')) return { status: 'ahead', files: options.files || [{ filename: 'src/data/routes/wisconsin.ts' }] };
    if (path.startsWith('/contents/')) { const file = path.split('/').at(-1)!.split('?')[0]; return { content: fs.readFileSync(`.github/workflows/${file}`).toString('base64') }; }
    if (path.startsWith('/actions/workflows/')) {
      const index = productionWorkflows.indexOf(path.split('/')[3]);
      if (path.includes('status=success')) return { workflow_runs: options.baseline ? [run(index, options.alreadyCurrent ? target : old)] : [] };
      return { workflow_runs: options.existing ? [run(index, target, options.failedExisting ? 'completed' : 'in_progress', options.failedExisting ? 'failure' : null)] : [] };
    }
    throw new Error(`Unexpected API read ${path}`);
  };
  return { writes, reads, reports, invoke: () => dispatchMergedDeployments({ api, repository, gateRunId: 100, sleep: async () => {}, onReport: (r: any) => reports.push(r) }) };
}

describe('merged publication handoff', () => {
  it('resolves an empty run PR list and a REST PR without merge_commit_sha, then pins deployments', async () => {
    const f = fixture(), result = await f.invoke();
    expect(result.status).toBe('deployments-requested'); expect(result.runIds).toEqual([901, 902, 903]);
    expect(f.writes.every(w => w.body.ref === 'main' && w.body.inputs.source_revision === merged)).toBe(true);
    expect(f.writes.map(w => w.body.inputs.gate_run_id)).toEqual(['100', '100', undefined]);
    expect(f.reads).toContain(`/commits/${tested}/pulls?per_page=100&page=1`);
    expect(f.reads).toContain('/graphql'); expect(result.mergeRevision).toBe(merged);
  });
  it.each([{ fork: true }, { badGate: true }, { changedHead: true }, { newer: true, diverged: true }, { badMergeHead: true }, { missingMerge: true }])('does not publish untrusted, failed or obsolete test evidence: %j', async options => {
    const f = fixture(options); await expect(f.invoke()).rejects.toThrow(); expect(f.writes).toEqual([]);
  });
  it('records an unmerged PR without dispatching or pretending it is published', async () => {
    const f = fixture({ unmerged: true }); expect((await f.invoke()).status).toBe('not-merged'); expect(f.writes).toEqual([]);
    expect(f.reads.filter(p => p === '/pulls/110')).toHaveLength(13);
  });
  it('does not dispatch a stale plan if main advances during read-only planning', async () => {
    const f = fixture({ advanceDuringPlan: true }); await expect(f.invoke()).rejects.toThrow('Main advanced'); expect(f.writes).toEqual([]);
  });
  it('selects component paths from their actual workflow filters', async () => {
    const f = fixture({ baseline: true, files: [{ filename: 'src/components/AccessPlanningContext.astro' }] });
    const result = await f.invoke(); expect(result.runIds).toHaveLength(2);
    expect(result.components[2].state).toBe('not-affected');
  });
  const [frontend, api, worker] = productionWorkflows;
  it.each([
    ['src/server/routes/admin.ts', [api]],
    ['scripts/lib/api-package.mjs', [api]],
    ['scripts/stage-api-upload.mjs', [api]],
    ['scripts/lib/api-upload.mjs', [api]],
    ['scripts/lib/cloudflare-frontend.mjs', [frontend]],
    ['src/server/river-snapshot.ts', [worker]],
    ['.dockerignore', [worker]],
    ['infra/azure/snapshot-worker/package-lock.json', [worker]],
    ['src/server/routes/river-geometry.ts', [frontend, api]],
    ['src/lib/gauge-coverage.ts', [frontend, api]],
    ['src/lib/operations.ts', [frontend, api]],
    ['docs/operations/tasks.json', [frontend, api]],
    ['packages/api-client/src/index.ts', [frontend, api]],
    ['package-lock.json', [frontend, api]],
    ['src/lib/scoring.ts', productionWorkflows],
    ['src/lib/scoring/weather.ts', productionWorkflows],
    ['src/lib/scoring/breakdown.test.ts', []],
    ['src/data/routes/wisconsin.ts', productionWorkflows],
    ['packages/api-contract/src/index.ts', productionWorkflows],
    ['docs/operations/run-archive/chunk.jsonl', []],
    ['docs/operations/orchestrator-runbook.md', []],
    ['scripts/lib/merged-deployments.test.ts', []],
    ['src/lib/scoring.test.ts', []],
    ['packages/geo/src/index.test.ts', []],
    ['apps/mobile/src/lib/ranking.ts', []],
  ] as [string, string[]][])('selects deployments for %s', async (filename, expected) => {
    const f = fixture({ baseline: true, files: [{ filename }] });
    const result = await f.invoke();
    expect(result.components.filter(c => c.affected).map(c => c.workflow)).toEqual(expected);
    expect(f.writes).toHaveLength(expected.length);
  });
  it('keeps every fast-path guide outside production workflow filters', async () => {
    const policy = JSON.parse(fs.readFileSync('docs/operations/gate-policy.json', 'utf8'));
    const files = policy.documentationOnly.modifiedGuides.map((filename: string) => ({ filename }));
    expect(files.length).toBeGreaterThan(0);
    const f = fixture({ baseline: true, files });
    expect((await f.invoke()).status).toBe('no-deployment-needed');
    expect(f.writes).toEqual([]);
  });
  it('does not redeploy docs-only or already deployed revisions', async () => {
    for (const options of [{ baseline: true, files: [{ filename: 'docs/audits/note.json' }] }, { baseline: true, alreadyCurrent: true }]) {
      const f = fixture(options); expect((await f.invoke()).status).toBe('no-deployment-needed'); expect(f.writes).toEqual([]);
    }
  });
  it('uses each published baseline rather than losing changes from skipped intermediate handoffs', async () => {
    const f = fixture({ baseline: true, newer: true }); const result = await f.invoke();
    expect(result.sourceRevision).toBe(newer); expect(f.reads).toContain(`/compare/${old}...${newer}`);
    expect(f.writes.every(w => w.body.inputs.source_revision === newer)).toBe(true);
    expect(f.writes.every(w => !w.body.inputs.gate_run_id)).toBe(true);
  });
  it('includes old paths of renamed files and safely handles truncated comparison lists', async () => {
    for (const files of [[{ filename: 'docs/archived.ts', previous_filename: 'src/data/old.ts' }], Array.from({ length: 300 }, (_, i) => ({ filename: `docs/audits/${i}.json` }))]) {
      const f = fixture({ baseline: true, files }); expect((await f.invoke()).runIds).toHaveLength(3);
    }
  });
  it('reuses existing runs on retries and surfaces their failures', async () => {
    const f = fixture({ baseline: true, existing: true }); expect((await f.invoke()).runIds).toEqual([500, 501, 502]); expect(f.writes).toEqual([]);
    const bad = fixture({ baseline: true, existing: true, failedExisting: true }); await expect(bad.invoke()).rejects.toThrow('existing deployment'); expect(bad.writes).toEqual([]);
  });
  it('records unknown POST outcome and does not retry it', async () => {
    const f = fixture({ unknownDispatch: true }); await expect(f.invoke()).rejects.toThrow('timeout');
    expect(f.writes).toHaveLength(1); expect(f.reports.at(-1).components[0].state).toBe('dispatch-outcome-unknown'); expect(f.reports.at(-1).status).toBe('failed');
  });
  it('distinguishes pinned source identity from workflow-definition SHA and excludes asset-only checks', () => {
    expect(deploymentSource({ head_sha: newer, display_title: `${names[0]} · ${merged} · deploy` }, names[0])).toBe(merged);
    expect(deploymentSource({ head_sha: merged, display_title: `${names[0]} · ${merged} · assets-only` }, names[0])).toBeNull();
    expect(matchesDeploymentPaths(['src/private/a.ts'], ['src/**', '!src/private/**'])).toBe(false);
  });
  it('keeps workflow checkout, package and producer identities aligned with the pinned input', () => {
    for (const file of productionWorkflows) {
      const source = fs.readFileSync(`.github/workflows/${file}`, 'utf8'), config = parse(source);
      expect(config.on.workflow_dispatch.inputs.source_revision.type).toBe('string');
      const steps = Object.values(config.jobs).flatMap((job: any) => job.steps);
      const sourceCheckout = steps.find((s: any) => s.uses?.startsWith('actions/checkout@') && s.with?.ref === '${{ env.SOURCE_REVISION }}');
      expect(sourceCheckout).toBeDefined();
      if (file !== 'azure-container-apps-snapshot-worker.yml') {
        expect(config.on.workflow_dispatch.inputs.gate_run_id.type).toBe('string');
        const prior = steps.find((step: any) => step.id === 'prior');
        expect(prior.run).toBe('node scripts/lib/verified-gate.mjs');
        expect(steps.find((step: any) => ['npm test', 'npm run test:api'].includes(step.run))?.if)
          .toContain("steps.prior.outputs.reuse != 'true'");
      }
      if (file === 'azure-container-apps-snapshot-worker.yml') {
        expect(sourceCheckout.with.path).toBe('snapshot-source');
        expect(source).toContain('--tag "$tag" snapshot-source');
      }
      expect(source).not.toContain('$GITHUB_SHA');
      expect(source).not.toContain('DEPLOYMENT_EXPECTED_REVISION: ${{ github.sha }}');
    }
    const publisher = parse(fs.readFileSync('.github/workflows/publish-merged-changes.yml', 'utf8'));
    expect(publisher.on.workflow_run.workflows).toEqual(['Operations gates']);
    expect(publisher.jobs.handoff.permissions.contents).toBe('read');
    expect(publisher.jobs.verify).toBeUndefined();
    const checker = parse(fs.readFileSync('.github/workflows/verify-merged-deployments.yml', 'utf8'));
    expect(Object.keys(checker.on)).toEqual(['workflow_dispatch']);
    expect(checker.on.workflow_dispatch.inputs.deployment_run_id.required).toBe(true);
    for (const file of productionWorkflows) {
      const { jobs } = parse(fs.readFileSync('.github/workflows/' + file, 'utf8'));
      const request = jobs.request_check;
      expect(request.needs).toBe(file.includes('snapshot-worker') ? 'verify' : 'build_and_deploy');
      expect(jobs[request.needs]).toBeDefined();
      if (file.includes('snapshot-worker')) {
        expect(jobs.verify.needs).toBe('deploy');
        expect(jobs.verify.environment).toBe('${{ needs.deploy.outputs.timer }}');
        expect(jobs.deploy.steps.some((s: any) => s.run?.includes('wait-for-snapshot-execution'))).toBe(false);
        const observe = jobs.verify.steps.find((s: any) => s.run?.includes('wait-for-snapshot-execution'));
        expect(observe.env.SNAPSHOT_IMAGE).toContain('needs.deploy.outputs.digest');
        expect(observe.env.SNAPSHOT_DEPLOYMENT_START).toContain('needs.deploy.outputs.started_at');
      }
      expect(request.if).toContain("always() && github.ref == 'refs/heads/main'");
      if (file.includes('static-web-apps')) expect(request.if).toContain('!inputs.verify_existing_assets');
      expect(request.permissions).toEqual({ actions: 'write' });
      expect(request.steps).toHaveLength(1);
      expect(request.steps[0].run).toContain('gh workflow run verify-merged-deployments.yml');
      expect(request.steps[0].run).toContain('--ref main -f deployment_run_id="$GITHUB_RUN_ID"');
    }
    expect(checker.permissions).toEqual({ actions: 'read', contents: 'read' });
    const steps = publisher.jobs.handoff.steps;
    const index = steps.findIndex((s: any) => s.with?.name?.startsWith('publication-watch-'));
    expect(index).toBeGreaterThan(0);
    expect(steps[index + 1].run).toContain('--monitor --once');
  });
  it('only installs the locked parser for dispatch and keeps the monitor install-free', () => {
    const config = parse(fs.readFileSync('.github/workflows/publish-merged-changes.yml', 'utf8'));
    const { handoff } = config.jobs;
    const { verify } = parse(fs.readFileSync('.github/workflows/verify-merged-deployments.yml', 'utf8')).jobs;
    for (const job of [handoff, verify]) {
      const checkout = job.steps.find((step: any) => step.uses?.startsWith('actions/checkout@'));
      expect(checkout.with['sparse-checkout'].trim().split('\n')).toEqual(['/.nvmrc', '/scripts/publication/']);
      expect(checkout.with['sparse-checkout-cone-mode']).toBe(false);
    }
    const installs = (job: any) => job.steps.filter((step: any) => step.run?.includes('npm '));
    expect(installs(handoff)).toHaveLength(1);
    expect(installs(handoff)[0].run).toContain('npm ci --prefix scripts/publication --ignore-scripts');
    expect(installs(verify)).toEqual([]);
    const root = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    const lock = JSON.parse(fs.readFileSync('scripts/publication/package-lock.json', 'utf8'));
    expect(Object.keys(lock.packages)).toEqual(['', 'node_modules/yaml']);
    expect(lock.packages['node_modules/yaml'].version).toBe(root.overrides.yaml);
    expect(lock.packages['node_modules/yaml'].integrity).toMatch(/^sha512-/);
  });
  it('uses the current API version, accepts compare paths and never retries POST errors', async () => {
    const calls: any[] = [];
    const api = githubClient(repository, 'synthetic-token', async (url: any, init: any) => { calls.push({ url, init }); return new Response(JSON.stringify({ ok: true })); });
    await api(''); await api(`/compare/${old}...${merged}`); await api('/actions/workflows/a.yml/dispatches', { ref: 'main' });
    expect(calls).toHaveLength(3); expect(calls[2].init.headers['X-GitHub-Api-Version']).toBe('2026-03-10'); expect(calls[2].init.redirect).toBe('error');
    await api('/graphql', { query: 'query { viewer { login } }' });
    expect(calls[3].url).toBe('https://api.github.com/graphql');
  });
});

describe('deployment completion observer', () => {
  it('runs the monitor with only the two scripts and the handoff artifact', () => {
    const cwd = fs.mkdtempSync(join(tmpdir(), 'pt-monitor-'));
    try {
      for (const file of ['merged-deployment-handoff.mjs', 'merged-deployments.mjs']) {
        fs.copyFileSync(join('scripts/publication', file), join(cwd, file));
      }
      fs.writeFileSync(join(cwd, 'publication-handoff.json'), JSON.stringify({
        sourceRevision: merged, runIds: [9], components: [{ name: 'API', runId: 9 }],
      }));
      execFileSync(process.execPath, ['--input-type=module', '-e', `
        process.argv.push('--monitor');
        globalThis.fetch = async () => Response.json({
          id: 9, status: 'completed', conclusion: 'success', display_title: 'API \u00b7 ${merged} \u00b7 deploy'
        });
        await import('./merged-deployment-handoff.mjs');
      `], { cwd, timeout: 5000, env: { GITHUB_REPOSITORY: repository, GH_TOKEN: 'synthetic-token' } });
      const report = JSON.parse(fs.readFileSync(join(cwd, 'publication-result.json'), 'utf8'));
      expect(report.status).toBe('deployment-workflows-succeeded');
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });
  it('checks each requested run once and leaves unfinished work pending', async () => {
    const handoff = { sourceRevision: merged, runIds: [1, 2], components: [{ runId: 1, name: 'A' }, { runId: 2, name: 'B' }] };
    const calls: string[] = [];
    const api = async (path: string) => {
      calls.push(path);
      const id = Number(path.split('/').at(-1));
      return { id, status: id === 1 ? 'completed' : 'in_progress', conclusion: id === 1 ? 'success' : null,
        display_title: handoff.components[id - 1].name + ' · ' + merged + ' · deploy' };
    };
    expect((await observeHandoff({ api, handoff })).status).toBe('waiting');
    expect(calls).toEqual(['/actions/runs/1', '/actions/runs/2']);
    await expect(observeHandoff({ api, handoff: { ...handoff, components: [] } })).rejects.toThrow('identity');
    await expect(observeHandoff({ api: async () => ({ ...(await api('/actions/runs/1')), conclusion: 'cancelled' }),
      handoff: { ...handoff, runIds: [1] } })).rejects.toThrow('cancelled');
  });
  it('matches only trusted handoffs referencing the completed deployment, including reuse', async () => {
    const name = 'publication-watch-' + merged;
    const run = { id: 9, path: '.github/workflows/' + productionWorkflows[0], head_repository: { full_name: repository },
      head_branch: 'main', status: 'completed', display_title: names[0] + ' · ' + merged + ' · deploy' };
    const downloads: number[] = [];
    const api = async (path: string) => {
      if (path === '/actions/runs/9') return run;
      if (path.startsWith('/actions/artifacts?name=' + name + '&')) {
        return { artifacts: [1, 2, 3, 4, 5].map(id => ({ name, expired: id === 5, workflow_run: { id, head_branch: 'main' } })) };
      }
      const id = Number(path.split('/').at(-1));
      return { ...run, id, event: 'workflow_run', path: id === 4 ? 'other.yml' : '.github/workflows/publish-merged-changes.yml' };
    };
    const download = (id: number) => {
      downloads.push(id);
      const runId = id === 2 ? 10 : 9;
      return { runIds: [runId], sourceRevision: merged, components: [{ runId, workflow: productionWorkflows[0] }] };
    };
    const args = { api, repository, runId: 9, download };
    expect((await matchingHandoffs(args)).map(({ id }) => id)).toEqual([1, 3]);
    expect(downloads).toEqual([1, 2, 3]);
    run.display_title = names[0] + ' · ' + merged + ' · assets-only';
    expect(await matchingHandoffs(args)).toEqual([]);
    run.status = 'in_progress';
    await expect(matchingHandoffs(args)).rejects.toThrow('still running');
  });
  it('keeps a queued workflow name pending until GitHub publishes the pinned run title', async () => {
    const expectedSources = { 9: { name: names[0], sourceRevision: merged } };
    const run = { id: 9, status: 'queued', display_title: names[0] };
    const check = (observation: typeof run & { conclusion?: string }) =>
      waitForDeployments({ runIds: [9], expectedSources, once: true, api: async () => observation });
    expect((await check(run)).status).toBe('waiting');
    await expect(check({ ...run, id: 10 })).rejects.toThrow('different deployment run');
    await expect(check({ ...run, display_title: `${names[0]} · ${old} · deploy` })).rejects.toThrow('different pinned source');
    const done = { ...run, status: 'completed', conclusion: 'success' };
    await expect(check(done)).rejects.toThrow('different pinned source');
    expect((await check({ ...done, display_title: `${names[0]} · ${merged} · deploy` })).status).toBe('deployment-workflows-succeeded');
  });
  it('rejects a different run or pinned source even when that run succeeded', async () => {
    await expect(waitForDeployments({ runIds: [1], api: async () => ({ id: 2, status: 'completed', conclusion: 'success' }) })).rejects.toThrow('different deployment run');
    await expect(waitForDeployments({ runIds: [1], expectedSources: { 1: { name: names[0], sourceRevision: merged } }, api: async () => ({ id: 1, display_title: `${names[0]} · ${old} · deploy`, status: 'completed', conclusion: 'success' }) })).rejects.toThrow('different pinned source');
  });
  it('continues observing the original handle after a transient read failure', async () => {
    let reads = 0, time = 0; const paths: string[] = [];
    const result = await waitForDeployments({ runIds: [9], now: () => time, sleep: async (ms: number) => { time += ms; }, api: async (path: string) => {
      paths.push(path); if (++reads === 1) throw new Error('Transient observation timeout');
      return { id: 9, status: 'completed', conclusion: 'success' };
    } });
    expect(result.status).toBe('deployment-workflows-succeeded'); expect(paths).toEqual(['/actions/runs/9', '/actions/runs/9']);
  });
  it('follows the same run IDs until all are actually successful', async () => {
    let time = 0, round = 0; const paths: string[] = [];
    const result = await waitForDeployments({ runIds: [1, 2], now: () => time, sleep: async (ms: number) => { time += ms; round++; }, api: async (path: string) => {
      paths.push(path); return { id: Number(path.split('/').at(-1)), status: round ? 'completed' : 'in_progress', conclusion: round ? 'success' : null };
    } });
    expect(result.status).toBe('deployment-workflows-succeeded'); expect(new Set(paths)).toEqual(new Set(['/actions/runs/1', '/actions/runs/2']));
  });
  it('reports terminal failure and times out without retrying a deployment', async () => {
    await expect(waitForDeployments({ runIds: [1], api: async () => ({ id: 1, status: 'completed', conclusion: 'failure' }) })).rejects.toThrow('failure');
    let time = 0;
    await expect(waitForDeployments({ runIds: [1], now: () => time, timeoutMs: 1, sleep: async (ms: number) => { time += ms; }, api: async () => ({ id: 1, status: 'in_progress' }) })).rejects.toThrow('same run IDs');
  });
});
