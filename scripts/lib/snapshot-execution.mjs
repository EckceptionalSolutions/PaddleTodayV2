import assert from 'node:assert/strict';

export function findDeploymentExecution(runs, expectedImage, deployedAt) {
  return runs.find(run => Date.parse(run.startTime) >= deployedAt
    && run.images?.length && run.images.every(image => image === expectedImage))?.name;
}

export async function waitForSnapshotExecution({ executionName, findExecution, expectedImage, readExecution, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = Date.now, timeoutMs = (findExecution ? 45 : 10) * 60000, onAttempt = () => {} }) {
  assert.ok(expectedImage);
  if (!findExecution) assert.match(executionName, /^[a-z0-9-]+$/);
  const deadline = now() + timeoutMs;
  while (true) {
    let execution;
    try {
      if (!executionName) executionName = await findExecution();
      if (executionName) {
        assert.match(executionName, /^[a-z0-9-]+$/);
        execution = await readExecution(executionName);
      } else {
        onAttempt({ state: 'waiting-for-scheduled-execution' });
      }
    } catch (error) {
      onAttempt({ name: executionName, state: 'observation-error', error: error.message });
      if (/AuthorizationFailed|Forbidden|\b(401|403)\b/.test(error.message)) throw error;
    }
    if (execution) {
      assert.equal(execution.name, executionName, 'Observed a different execution');
      onAttempt(execution);
      if (execution.images?.length) assert.ok(execution.images.every(image => image === expectedImage), 'Execution uses a different image revision');
      if (execution.status === 'Succeeded') {
        assert.ok(execution.images?.length, 'Completed execution has no image identity');
        return execution;
      }
      if (['Failed', 'Stopped', 'Canceled', 'Cancelled'].includes(execution.status)) throw new Error(`Snapshot execution ${executionName}: ${execution.status}`);
    }
    assert.ok(now() < deadline, `Timed out observing ${executionName}; it may still be running. Inspect this execution before starting another.`);
    await sleep(executionName ? 10000 : 30000);
  }
}
