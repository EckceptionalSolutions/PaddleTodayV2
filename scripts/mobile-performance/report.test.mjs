import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, summarize } from './report.mjs';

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
