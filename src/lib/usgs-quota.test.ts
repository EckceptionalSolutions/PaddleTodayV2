import { describe, expect, it, vi } from 'vitest';
import { createUsgsQuota, UsgsQuotaDeferred } from './usgs-quota';

const budget = (n: number) => new Response(null, { headers: { 'X-RateLimit-Remaining': String(n) } });

describe('USGS snapshot reserve', () => {
  it('holds optional traffic at 250 and admits scheduled requests without probing', async () => {
    const quota = createUsgsQuota(() => 0);
    const probe = vi.fn(async () => budget(250));
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    const finish = await quota.acquire('scheduled', 'test', probe);
    finish(budget(249));
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('shares the cold probe and admits only one concurrent caller at 251', async () => {
    const quota = createUsgsQuota(() => 0);
    const probe = vi.fn(async () => budget(251));
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => quota.acquire('optional', 'test', probe)));
    const admitted = results.filter(result => result.status === 'fulfilled');
    expect(admitted).toHaveLength(1);
    expect(probe).toHaveBeenCalledTimes(1);
    admitted[0].value(budget(250));
  });

  it('keeps the lower balance when overlapping responses arrive out of order', async () => {
    const quota = createUsgsQuota(() => 0);
    const probe = vi.fn(async () => budget(252));
    const a = await quota.acquire('optional', 'test', probe);
    const b = await quota.acquire('optional', 'test', probe);
    b(budget(250));
    a(budget(251));
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
  });

  it('waits through Retry-After and checks the replenished budget before resuming', async () => {
    let now = 0;
    const quota = createUsgsQuota(() => now);
    const probe = vi.fn().mockResolvedValueOnce(new Response(null, {status: 429, headers: { 'Retry-After': '900' }}))
      .mockResolvedValueOnce(budget(800));
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    now += 899_000;
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    now += 1000;
    const done = await quota.acquire('optional', 'test', probe);
    done(budget(799));
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('defers optional work when the balance is unknown and rechecks after backoff', async () => {
    let now = 0;
    const quota = createUsgsQuota(() => now);
    const probe = vi.fn().mockResolvedValueOnce(new Response(null)).mockResolvedValueOnce(budget(400));
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    await expect(quota.acquire('optional', 'test', probe)).rejects.toThrow(UsgsQuotaDeferred);
    now += 60_000;
    const done = await quota.acquire('optional', 'test', probe);
    done();
    expect(probe).toHaveBeenCalledTimes(2);
  });
});
