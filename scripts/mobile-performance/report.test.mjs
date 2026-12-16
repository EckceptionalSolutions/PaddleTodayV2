import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectNativeRuns } from './native-runs.mjs';
import { compare, summarize } from './report.mjs';

function timing(metric, ms = 12) {
  return '[paddle-timing] ' + JSON.stringify({ platform: 'android', metric, ms });
}
const launch = ['home', 'scrollFrameMean', 'scrollFrameMax', 'detail', 'access'].map(key => timing(key));
const five = Array(5).fill(launch).flat();

test('gives each native launch equal weight despite extra gestures', async () => {
  const results = await collectNativeRuns(['unrelated', ...five, timing('detail', 999)], 'android');
  for (const values of Object.values(results)) assert.deepEqual(values, [12, 12, 12, 12, 12]);
});

test('rejects partial, repeated, corrupted and cross-platform captures', async () => {
  await assert.rejects(collectNativeRuns([...launch, ...Array(5).fill(launch.slice(1)).flat()], 'android'), /five/);
  await assert.rejects(collectNativeRuns([...five.slice(0, 4), ...five], 'android'), /Missing access/);
  await assert.rejects(collectNativeRuns(five.slice(1), 'android'), /before Home/);
  await assert.rejects(collectNativeRuns(five, 'ios'), /Unexpected/);
  await assert.rejects(collectNativeRuns([...five, '[paddle-timing]'], 'android'), /Malformed/);
  await assert.rejects(collectNativeRuns([...five, timing('detail', 0)], 'android'), /Unexpected/);
});

test('keeps raw samples, uses nearest-rank p95 and rejects broken runs', () => {
  assert.deepEqual(summarize([3, 1, 4, 2]), { median: 2.5, p95: 4, samples: [3, 1, 4, 2] });
  for (const values of [[], [0], [NaN], [Infinity], [-1]]) assert.throws(() => summarize(values));
});

test('requires both relative and absolute changes before flagging a regression', () => {
  const limits = { startup: [1.5, 100] };
  const result = (median, samples) => compare({ startup: samples }, { startup: { median } }, limits).startup;
  assert.equal(result(100, [170, 160, 980]).regression, false);
  assert.equal(result(400, [500, 590, 888]).regression, false);
  assert.equal(result(400, [500, 650, 900]).regression, true);
  assert.throws(() => compare({ startup: [200] }, {}, limits), /baseline/);
});
