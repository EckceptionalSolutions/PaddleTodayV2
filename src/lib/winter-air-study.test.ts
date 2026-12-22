import { describe, expect, it, vi } from 'vitest';
import { summarizeAirStudy } from '../../scripts/report-winter-air';
import { BlobPreconditionError } from './blob-storage';
import { duration, prefix, recordAirStudy, type AirCheck } from './winter-air-study';

const start = Date.parse('2026-12-21T13:15:00Z');
const time = (minutes: number) => new Date(start + minutes * 60_000).toISOString();

describe('winter air trial', () => {
  it('keeps a single fixed 30-day window and one record per publication across restarts', async () => {
    const files = new Map<string, unknown>();
    const store = {
      readJson: async <T>(key: string) => files.get(key) as T ?? null,
      writeJson: vi.fn(async (key: string, value: unknown, options?: { ifNoneMatch?: string }) => {
        expect(options?.ifNoneMatch).toBe('*');
        if (files.has(key)) throw new BlobPreconditionError();
        files.set(key, value);
      }),
    };
    for (const offset of [0, 0, -60, duration / 60000 - 1, duration / 60000]) {
      await recordAirStudy([], time(offset), store);
    }
    expect(files.size).toBe(3);
    expect(files.get(prefix + 'start.json')).toBe(start);
    expect(files.get(prefix + start + '.json')).toMatchObject({ checks: [], freezeHours: 'utc' });
    expect(files.has(prefix + (start + duration - 60000) + '.json')).toBe(true);
    const write = vi.fn();
    await recordAirStudy([], time(32 * 1440), { ...store, readJson: async () => null, writeJson: write });
    expect(write).not.toHaveBeenCalled();
  });

  it('counts genuine transitions, shared reports and delayed reversions without bridging missing runs', () => {
    const run = (minutes: number, context: AirCheck['context'], grace: boolean) => ({
      generatedAt: time(minutes), routes: 2, checks: ['a', 'b'].map(slug => ({
        context, grace, slug, station: 'TEST', airAt: time(0), freezeAt: undefined,
        flowMs: 1000, airMs: minutes * 60000, blockers: ['air-age'],
      })),
    });
    const utc = (minutes: number, context: AirCheck['context'], grace: boolean): AirRun =>
      ({ ...run(minutes, context, grace), freezeHours: 'utc' });
    const deployment = summarizeAirStudy(start, [
      run(0, 'recent-freeze', true), run(30, 'recent-freeze', true),
      utc(60, 'possible-ice', false), utc(90, 'recent-freeze', true), utc(120, 'possible-ice', true),
    ]);
    expect(deployment).toMatchObject({ snapshots: 5, gaps: 0, liveReversions: 2, liveOpportunities: 4,
      trialOpportunities: 4, trialReversions: 0, avoided: 2, byFreezeHours: {
        rolling: { snapshots: 2, liveOpportunities: 2, liveReversions: 0 },
        utc: { snapshots: 3, liveOpportunities: 2, liveReversions: 2, avoided: 2 },
      } });
    const summary = summarizeAirStudy(start, [
      run(90, 'recent-freeze', true), run(120, 'possible-ice', true), run(150, 'possible-ice', false),
      run(180, 'recent-freeze', true), run(240, 'possible-ice', true),
      run(270, 'recent-freeze', true), run(300, 'reported', false), run(330, 'possible-ice', false),
      run(30 * 1440, 'possible-ice', true),
    ]);
    expect(summary).toMatchObject({ snapshots: 8, gaps: 1, liveReversions: 2, avoided: 2,
      trialReversions: 2, routesHelped: 2, stationsHelped: 1, distinctDelayedReports: 1,
      liveOpportunities: 2, trialOpportunities: 6, graceOnly: 4 });
  });
});
