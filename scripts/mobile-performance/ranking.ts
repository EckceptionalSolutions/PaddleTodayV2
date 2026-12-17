import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import assert from 'node:assert/strict';
import { todaySlides } from '../../apps/mobile/src/lib/today-slides';
import { rivers, location } from './fixture';
import { nearbyBoardRoutes, eligibleTodayPick, selectHomeRanking, buildBoardSnapshot, selectSkipExample } from '../../apps/mobile/src/lib/ranking';

const samples: Record<string, number[]> = {};
const source = rivers as unknown as RiverSummaryApiItem[];
const rows = nearbyBoardRoutes(source, location);
const boardTimes: number[] = [];
for (let batch = 0; batch < 12; batch++) {
  const start = performance.now();
  for (let j = 0; j < 30; j++) {
    const nearby = nearbyBoardRoutes(source, location);
    buildBoardSnapshot(nearby);
    todaySlides(nearby, false);
    selectSkipExample(nearby);
  }
  if (batch >= 3) boardTimes.push((performance.now() - start) / 30);
}
samples['node-board'] = boardTimes;
const eligible = rows.filter(row => eligibleTodayPick(row));
assert.equal(eligible.length, 420);
for (const mode of ['best', 'closest', 'score', 'certain'] as const) {
  const times: number[] = [];
  for (let batch = 0; batch < 12; batch++) {
    const start = performance.now();
    for (let j = 0; j < 50; j++) selectHomeRanking(eligible, rows, mode);
    if (batch >= 3) times.push((performance.now() - start) / 50);
  }
  samples['node-' + mode] = times;
}
console.log(JSON.stringify(samples));
