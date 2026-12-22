import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

const az = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ spawnSync: az }));
const desired = {
  RIVER_HISTORY_CONTAINER_SAS_URL: 'sensitive-fixture',
  RIVER_HISTORY_BLOB_PREFIX: 'river-history',
  HISTORY_TIME_ZONE: 'America/Chicago',
  RIVER_HISTORY_DAILY_SUMMARY_MODE: 'legacy',
};
const existing = Object.entries(desired).map(([name, value]) => ({ name, value }));
const configure = () => import('../configure-api-history.mjs');

beforeEach(() => {
  vi.resetModules();
  az.mockReset();
  vi.stubEnv('AZURE_WEBAPP_NAME', 'fixture');
  for (const [key, value] of Object.entries(desired)) vi.stubEnv(key, value);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it.each([[-1, true], [29, true], [31, false]] as const)('checks account expiry %i days away without writing or printing the credential', async (days, warn) => {
  const expiry = new Date(Date.now() + days * 86400000).toISOString();
  const value = 'https://example.test/account?sig=secret-fixture&se=' + expiry;
  const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
  az.mockReturnValue({ status: 0, stdout: JSON.stringify([...existing, { name: 'ACCOUNT_DATA_CONTAINER_SAS_URL', value }]) });
  await configure();
  expect(az).toHaveBeenCalledTimes(1);
  expect(warnings).toHaveBeenCalledTimes(warn ? 1 : 0);
  if (warn) expect(warnings).toHaveBeenCalledWith(expect.stringContaining(expiry));
  expect(JSON.stringify(warnings.mock.calls)).not.toContain('secret-fixture');
});

it('skips a write and recycle when history settings already match', async () => {
  az.mockReturnValue({ status: 0, stdout: JSON.stringify(existing) });
  await configure();
  expect(az).toHaveBeenCalledTimes(1);
  expect(az.mock.calls[0][1][3]).toBe('list');
});

it('updates only changed or missing settings, including secret rotation', async () => {
  az.mockReturnValueOnce({ status: 0, stdout: JSON.stringify(existing.slice(0, 3)) })
    .mockReturnValueOnce({ status: 0 });
  vi.stubEnv('RIVER_HISTORY_CONTAINER_SAS_URL', 'rotated');
  await configure();
  expect(az).toHaveBeenCalledTimes(2);
  expect(az.mock.calls[1][1].slice(8)).toEqual([
    '--settings', 'RIVER_HISTORY_CONTAINER_SAS_URL=rotated', 'RIVER_HISTORY_DAILY_SUMMARY_MODE=legacy', '--output', 'none',
  ]);
});

it('fails closed without exposing CLI output on failed reads or writes', async () => {
  az.mockReturnValueOnce({ status: 0, stdout: 'sensitive-fixture' });
  await expect(configure()).rejects.toThrow(/^Unreadable API history settings\.$/);
  expect(az).toHaveBeenCalledTimes(1);
  vi.resetModules();
  az.mockReturnValueOnce({ status: 0, stdout: '[]' }).mockReturnValueOnce({ status: 1, stderr: 'sensitive-fixture' });
  await expect(configure()).rejects.toThrow(/^API history settings set failed\.$/);
});

it('applies settings before package restart and checks the running revision without restarting again', () => {
  const workflow = parse(readFileSync('.github/workflows/azure-app-service-api.yml', 'utf8'));
  const steps = workflow.jobs.build_and_deploy.steps;
  const deploy = steps.findIndex((s: any) => s.uses === 'azure/webapps-deploy@v3');
  expect(steps[deploy - 1].run).toBe('node scripts/configure-api-history.mjs');
  expect(steps[deploy].with.restart).toBe(true);
  expect(steps[deploy + 1].run).toBe('node scripts/wait-for-api-revision.mjs');
  expect(JSON.stringify(steps)).not.toContain('az webapp restart');
});
