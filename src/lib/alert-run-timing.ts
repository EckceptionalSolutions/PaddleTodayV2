// Diagnostics only. A returned evaluator can still report failures, and a
// successful write is not proof of evaluation, notification or delivery.
function emit(tag: string, fields: Record<string, string | number | null>) {
  try { console.log(tag, JSON.stringify(fields)); }
  catch { /* Logging must not turn a committed write into a failed job. */ }
}

export function logSnapshotWrite(generatedAt: string, startedMs: number) {
  emit('[snapshot-write]', { generationMs: Date.parse(generatedAt), startedMs, acknowledgedMs: Date.now() });
}

export async function timeAlertRun<T extends { generationMs: number | null }>(
  mode: 'threshold' | 'area', evaluate: () => Promise<T>,
): Promise<T> {
  const startedMs = Date.now();
  let result: T | undefined;
  try {
    result = await evaluate();
    return result;
  } finally {
    emit('[alert-run]', {
      mode, generationMs: result?.generationMs ?? null, startedMs, finishedMs: Date.now(),
      outcome: result ? 'returned' : 'threw',
    });
  }
}
