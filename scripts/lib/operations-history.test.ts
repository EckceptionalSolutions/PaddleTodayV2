import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildOperationsBrief } from '../../src/lib/operations-brief';
import { latestByKind, routeWindow, type OperationsRun, type RunHistory } from '../../src/operations/run-history';
import { readAllRuns, readBriefRuns, updateRunHistory } from './operations-history';

const dirs: string[] = [];
const now = new Date('2026-12-15T12:00:00Z');
const day = 86_400_000;
const ago = (days: number) => new Date(now.getTime() - days * day).toISOString();
const read = (path: string): RunHistory => JSON.parse(readFileSync(path, 'utf8'));

function fixture(runs: OperationsRun[]) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-history-'));
  dirs.push(dir);
  const path = join(dir, 'runs.json');
  writeFileSync(path, JSON.stringify({ version: 1, runs }));
  return path;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('operations run history', () => {
  it('reconstructs the original ledger in order and validates every committed archive and dashboard index', () => {
    const history = read('docs/operations/runs.json');
    const all = readAllRuns();
    // SHA-256 of JSON.stringify(runs) from main before archival (6d9691dfb).
    expect(createHash('sha256').update(JSON.stringify(all.slice(0, 13262))).digest('hex'))
      .toBe('c9c49db91740549ee416ea53c3f11284ab7dbab92463b1be7518aae4a591d690');
    const archive = history.archive!;
    const prefix = all.slice(0, archive.count);
    expect(archive.latestByKind).toEqual([...latestByKind(prefix).values()]);
    expect(archive.routeWindow).toEqual(routeWindow(prefix, archive.indexedAt));
    expect(history.runs).toEqual(all.slice(-history.runs.length));
    expect(history.runs.length).toBeLessThan(1256);
  });

  it('rotates on append, retaining duplicates, ties, late arrivals, and the complete brief', () => {
    const rows: OperationsRun[] = Array.from({ length: 2255 }, (_, i) =>
      ({ id: String(i), startedAt: ago(15), kind: 'archived', status: 'completed' }));
    rows[0] = { id: 'missing', kind: 'legacy' };
    rows[1001] = { id: 'late', startedAt: ago(50), completedAt: ago(0.2), kind: 'worker' };
    rows[1002] = { id: 'late', startedAt: ago(50), kind: 'worker' };
    rows[1003] = { id: 'invalid', startedAt: 'unknown' };
    const path = fixture(rows);
    const last = { id: 'late', startedAt: ago(2), kind: 'archived' };
    updateRunHistory(last, path, now.getTime());
    const history = read(path);
    expect(history.runs).toHaveLength(256);
    expect(history.archive?.chunks).toHaveLength(2);
    expect(readAllRuns(path)).toEqual([...rows, last]);
    const input = { now, tasks: [], artifacts: [], workflows: [] };
    const recent = readBriefRuns(now, path);
    expect(recent.runs).toHaveLength(1256);
    expect(buildOperationsBrief({ ...input, ...recent }))
      .toEqual(buildOperationsBrief({ ...input, runs: [...rows, last] }));
    expect([...latestByKind([...history.archive!.latestByKind, ...history.runs])])
      .toEqual([...latestByKind([...rows, last])]);
  });

  it('preserves the no-add streak, last reset and full 24-hour throughput window', () => {
    const row = (days: number, status: string) => ({ id: String(days), startedAt: ago(days), status, kind: 'route_worker' });
    const old = [row(10, 'blocked'), row(7, 'completed'), row(3, 'no_add'), row(2, 'blocked')];
    const window = routeWindow(old, now.getTime());
    expect(window.map(r => r.id)).toEqual(['2', '3', '7']);
    const extra = [row(0, 'completed'), row(1, 'blocked'), row(0.25, 'completed')];
    expect(routeWindow([...window, ...extra], now.getTime())).toEqual(routeWindow([...old, ...extra], now.getTime()));
    expect(routeWindow([...old, ...extra], now.getTime()).map(r => r.id)).toEqual(['0', '0.25', '1']);
  });

  it('fails closed on conflicting writers or corrupt chunks and leaves the active file readable', () => {
    const path = fixture(Array(1256).fill({ id: 'repeat', startedAt: ago(0) }));
    updateRunHistory(undefined, path, now.getTime());
    const history = read(path);
    const digest = history.archive!.chunks[0].sha256;
    writeFileSync(join(dirs[0], 'run-archive', digest + '.jsonl'), '{}\n');
    expect(() => readAllRuns(path)).toThrow('checksum');
    expect(() => readBriefRuns(now, path)).toThrow('checksum');
    writeFileSync(path + '.lock', 'another writer');
    expect(() => updateRunHistory({ id: 'busy' }, path)).toThrow(/EEXIST/);
    expect(read(path)).toEqual(history);
  });
});
