import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

// Different edge locations can briefly disagree after the first successful probe.
// Retry only an otherwise valid release marker. Never mask an HTTP or content error.
export async function verifyFrontendRevision(get, expected, observations, sleep = wait) {
  let consecutive = 0;
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt) await sleep(consecutive ? 1500 : 5000);
    const response = await get('/.well-known/paddletoday-frontend-release.json', 200, {
      cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    const release = await response.json();
    assert.equal(release.format, 'PaddleTodayFrontendRelease');
    const revision = release.sourceRevision;
    if (!expected) return revision;
    assert.match(revision, /^[0-9a-f]{40}$/);
    observations.push(revision);
    consecutive = revision === expected ? consecutive + 1 : 0;
    if (consecutive === 2) return revision;
  }
  throw new Error(`Frontend did not stabilize on ${expected}. Observed ${observations.join(', ')}`);
}
