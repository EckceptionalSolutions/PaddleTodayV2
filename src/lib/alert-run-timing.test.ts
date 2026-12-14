import { afterEach, expect, it, vi } from 'vitest';
import { logSnapshotWrite, timeAlertRun } from './alert-run-timing';

afterEach(() => { vi.restoreAllMocks(); });

it('pairs the blob write interval with the exact board read, excluding other fields', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const generated = '2026-12-13T20:15:45.121Z';
  const generationMs = Date.parse(generated);
  vi.spyOn(Date, 'now').mockReturnValueOnce(generationMs + 700)
    .mockReturnValueOnce(generationMs + 900).mockReturnValueOnce(generationMs + 1700);
  logSnapshotWrite(generated, generationMs + 500);
  const result = { generationMs, snapshotFailures: 1, privateDestination: 'must not log' };
  expect(await timeAlertRun('threshold', async () => result)).toBe(result);
  expect(log.mock.calls).toEqual([
    ['[snapshot-write]', JSON.stringify({ generationMs, startedMs: generationMs + 500, acknowledgedMs: generationMs + 700 })],
    ['[alert-run]', JSON.stringify({ mode: 'threshold', generationMs, startedMs: generationMs + 900,
      finishedMs: generationMs + 1700, outcome: 'returned' })],
  ]);
});

it('does not attribute a disabled run or exception to a generation or print error details', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const error = new Error('private data');
  await timeAlertRun('area', async () => ({ generationMs: null }));
  await expect(timeAlertRun('threshold', async () => { throw error; })).rejects.toBe(error);
  const records = log.mock.calls.map(([, row]) => JSON.parse(row));
  expect(records).toMatchObject([
    { mode: 'area', generationMs: null, outcome: 'returned' },
    { mode: 'threshold', generationMs: null, outcome: 'threw' },
  ]);
  expect(JSON.stringify(records)).not.toContain('private data');
});

it('never changes publication or evaluation when the log sink fails', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => { throw new Error('closed'); });
  logSnapshotWrite('2026-12-13T20:15:45.121Z', Date.now());
  const value = { generationMs: null };
  expect(await timeAlertRun('area', async () => value)).toBe(value);
});
