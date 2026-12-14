import { afterEach, expect, it, vi } from 'vitest';
import { startTripMaintenance } from './trip-maintenance';

const { scan, maintain } = vi.hoisted(() => ({ scan: vi.fn(), maintain: vi.fn() }));
vi.mock('./account-deletion', () => ({ runDeletionMaintenance: scan }));
vi.mock('../lib/trip-storage', () => ({ tripStorage: () => ({ maintenance: maintain }) }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it.each([
  ['https://example.test/data?sp=rcwd&sig=private', 'missing-list-permission'],
  ['https://example.test/data?sp=rcwdl&sig=private', 'unknown'],
  ['invalid-private-url', 'unknown'],
])('keeps failed scans private and trip maintenance running (case %#)', async (sas, reason) => {
  vi.useFakeTimers();
  vi.stubEnv('TRIP_MAINTENANCE_ENABLED', '1');
  vi.stubEnv('ACCOUNT_DATA_CONTAINER_SAS_URL', sas);
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  scan.mockRejectedValueOnce(new Error('private details')).mockResolvedValueOnce({ scanned: 0 });
  startTripMaintenance();
  await vi.advanceTimersByTimeAsync(300_000);
  expect(error.mock.calls).toEqual([['[account-deletion] scan failed', { reason }]]);
  expect(scan).toHaveBeenCalledTimes(2);
  expect(maintain).toHaveBeenCalledTimes(2);
});
