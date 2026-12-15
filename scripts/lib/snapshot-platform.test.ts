import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { platformPlan } from './snapshot-platform.mjs';

function fixture() {
  const name = 'paddletoday-jobs';
  const deployment = { state: 'Succeeded', name, location: 'centralus' };
  const env = { state: 'Succeeded', destination: 'log-analytics', location: 'Central US', workspace: 'workspace' };
  const logs = { state: 'Succeeded', location: 'centralus', workspace: 'workspace', retention: 30, sku: 'PerGB2018', access: true };
  const template = {
    parameters: { containerAppsEnvironmentName: { type: 'string', defaultValue: name } },
    outputs: { environmentId: { type: 'string', value: 'id' } },
    resources: [{ type: 'Microsoft.OperationalInsights/workspaces', properties: {
      sku: { name: 'PerGB2018' }, retentionInDays: 30, features: { enableLogAccessUsingOnlyResourcePermissions: true },
    } }],
  };
  const desired = { ...template, metadata: { _generator: { version: 'new' } } };
  const deployed = structuredClone(template);
  deployed.parameters.containerAppsEnvironmentName.type = 'String';
  deployed.outputs.environmentId.type = 'String';
  const read = vi.fn(async (...args: string[]) => {
    switch (args.slice(0, 3).join(' ')) {
      case 'deployment group show': return deployment;
      case 'deployment group export': return deployed;
      case 'bicep build --file': return desired;
      case 'containerapp env show': return env;
      case 'monitor log-analytics workspace': return logs;
      default: throw new Error('Unexpected command or write');
    }
  });
  return { deployment, desired, deployed, env, logs, read, plan: (force = false) => platformPlan({ read, name, group: 'paddletoday', force }) };
}

describe('snapshot platform provisioning', () => {
  it('reuses the matching template only after reading both live resources', async () => {
    const f = fixture();
    expect((await f.plan()).provision).toBe(false);
    expect(f.read).toHaveBeenCalledTimes(5);
  });
  it('detects template edits including case-sensitive literals', async () => {
    const f = fixture();
    f.desired.parameters.containerAppsEnvironmentName.defaultValue = 'PaddleToday-Jobs';
    expect((await f.plan()).provision).toBe(true);
    const g = fixture();
    g.desired.resources[0].properties.retentionInDays = 60;
    expect((await g.plan()).provision).toBe(true);
  });
  it('allows explicit bootstrap when no history exists', async () => {
    const f = fixture();
    expect((await f.plan(true)).provision).toBe(true);
    expect(f.read).not.toHaveBeenCalled();
  });
  it('does not turn a missing or unreadable deployment into a write', async () => {
    const f = fixture();
    f.read.mockRejectedValueOnce(new Error('read failed'));
    await expect(f.plan()).rejects.toThrow('read failed');
    expect(f.read).toHaveBeenCalledTimes(1);
  });
  it('blocks incomplete deployment history and unhealthy or mismatched resources', async () => {
    for (const mutate of [
      (f: ReturnType<typeof fixture>) => { f.deployment.state = 'Failed'; },
      (f: ReturnType<typeof fixture>) => { f.deployment.name = 'other'; },
      (f: ReturnType<typeof fixture>) => { f.deployed.resources = []; },
      (f: ReturnType<typeof fixture>) => { f.env.state = 'Updating'; },
      (f: ReturnType<typeof fixture>) => { f.env.workspace = 'other'; },
      (f: ReturnType<typeof fixture>) => { f.logs.location = 'eastus'; },
      (f: ReturnType<typeof fixture>) => { f.logs.retention = 60; },
      (f: ReturnType<typeof fixture>) => { f.logs.access = false; },
    ]) {
      const f = fixture();
      mutate(f);
      await expect(f.plan()).rejects.toThrow();
    }
  });
  it('gates only platform writes and leaves the worker deployment and verification intact', () => {
    const config = parse(readFileSync('.github/workflows/azure-container-apps-snapshot-worker.yml', 'utf8'));
    expect(config.on.workflow_dispatch.inputs.provision_platform.default).toBe(false);
    const steps = config.jobs.deploy.steps;
    const plan = steps.findIndex((step: any) => step.id === 'platform');
    expect(steps[plan].run).toContain('check-snapshot-platform.mjs');
    expect(steps[plan + 1].if).toBe("steps.platform.outputs.provision == 'true'");
    expect(steps[plan + 1].run).toContain('--mode Incremental');
    const deploy = steps.findIndex((step: any) => step.id === 'deploy');
    expect(deploy).toBeGreaterThan(plan + 1);
    expect(steps[deploy].if).toBeUndefined();
    expect(config.jobs.verify.needs).toBe('deploy');
  });
});
