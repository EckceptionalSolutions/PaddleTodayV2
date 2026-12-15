import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { latestByKind, routeWindow, type OperationsRun, type RunChunk, type RunHistory } from '../../src/operations/run-history';

const defaultPath = 'docs/operations/runs.json';
const chunkSize = 1000;
const retain = 256;
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

function load(path: string): RunHistory {
  const history: RunHistory = JSON.parse(readFileSync(path, 'utf8'));
  if (history.version !== 1 || !Array.isArray(history.runs)) throw new Error('Invalid operations history');
  const archive = history.archive;
  if (archive && archive.chunks.reduce((n, chunk) => n + chunk.count, 0) !== archive.count) {
    throw new Error('Operations archive count mismatch');
  }
  return history;
}

function describeChunk(rows: OperationsRun[], sha256: string): RunChunk {
  let newest: number | null = null;
  let undated = 0;
  for (const run of rows) {
    const time = Date.parse(run.completedAt ?? run.startedAt ?? '');
    if (!Number.isFinite(time)) undated++;
    else if (newest === null || time > newest) newest = time;
  }
  return { sha256, count: rows.length, newest, undated };
}

function chunkPath(path: string, sha256: string) {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Invalid operations archive digest');
  return join(dirname(path), 'run-archive', sha256 + '.jsonl');
}

function readChunk(path: string, chunk: RunChunk): OperationsRun[] {
  const text = readFileSync(chunkPath(path, chunk.sha256), 'utf8');
  if (hash(text) !== chunk.sha256) throw new Error('Operations archive checksum mismatch');
  const rows = text.trimEnd().split('\n').map(line => JSON.parse(line));
  const actual = describeChunk(rows, chunk.sha256);
  if (actual.count !== chunk.count || actual.newest !== chunk.newest || actual.undated !== chunk.undated) {
    throw new Error('Operations archive metadata mismatch');
  }
  return rows;
}

// Full audit/dossier reads preserve insertion order, including duplicate IDs.
export function readAllRuns(path = defaultPath) {
  const { archive, runs } = load(path);
  return [...(archive?.chunks ?? []).flatMap(chunk => readChunk(path, chunk)), ...runs];
}

export function readBriefRuns(now: Date, path = defaultPath) {
  const history = load(path);
  const runs: OperationsRun[] = [];
  let skippedUndated = 0;
  const cutoff = now.getTime() - 7 * 86_400_000;
  for (const chunk of history.archive?.chunks ?? []) {
    if (chunk.newest !== null && chunk.newest >= cutoff) runs.push(...readChunk(path, chunk));
    else skippedUndated += chunk.undated;
  }
  runs.push(...history.runs);
  return { runs, skippedUndated, historicalKinds: history.archive?.latestByKind.map(run => run.kind) ?? [] };
}

// Write immutable chunks before replacing the manifest. An interrupted rotation
// leaves the original file readable and identical chunks can be reused on retry.
function rotate(history: RunHistory, path: string, now: number) {
  if (history.runs.length < chunkSize + retain) return;
  const archive = history.archive ??= { chunks: [], count: 0, latestByKind: [], routeWindow: [], indexedAt: now };
  if (now < archive.indexedAt) throw new Error('Cannot rotate operations history with an earlier clock');
  while (history.runs.length >= chunkSize + retain) {
    const rows = history.runs.splice(0, chunkSize);
    const text = rows.map(row => JSON.stringify(row) + '\n').join('');
    const chunk = describeChunk(rows, hash(text));
    const file = chunkPath(path, chunk.sha256);
    mkdirSync(dirname(file), { recursive: true });
    if (!existsSync(file)) writeFileSync(file, text, { flag: 'wx' });
    readChunk(path, chunk);
    archive.chunks.push(chunk);
    archive.count += chunk.count;
    archive.latestByKind = [...latestByKind([...archive.latestByKind, ...rows]).values()];
    archive.routeWindow = routeWindow([...archive.routeWindow, ...rows], now);
    archive.indexedAt = now;
  }
}

export function updateRunHistory(run?: OperationsRun, path = defaultPath, now = Date.now()) {
  const lock = path + '.lock';
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    const history = load(path);
    if (run) {
      history.runs.push(run);
      history.updatedAt = new Date(now).toISOString();
    }
    rotate(history, path, now);
    writeFileSync(temp, JSON.stringify(history, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
    rmSync(lock, { force: true });
  }
}
