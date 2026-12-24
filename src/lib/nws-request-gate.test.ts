import { afterEach, expect, it, vi } from 'vitest';
import { createNwsRequestGate } from './nws-request-gate';

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

it('spaces simultaneous attempts and applies a refusal to calls already queued', async () => {
  vi.useFakeTimers({ now: 0 });
  const gate = createNwsRequestGate();
  const starts: number[] = [];
  const requests = Promise.all(Array.from({ length: 3 }, async () => {
    await gate.acquire();
    starts.push(Date.now());
  }));
  await vi.advanceTimersByTimeAsync(50);
  gate.observe(new Response(null, { status: 403 }), 0);
  await vi.advanceTimersByTimeAsync(5200);
  await requests;
  expect(starts).toEqual([0, 5050, 5150]);
});

it('honors a long Retry-After without blocking the worker or sending queued calls', async () => {
  vi.useFakeTimers({ now: 0 });
  const gate = createNwsRequestGate();
  const busy = new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  gate.observe(busy, 0);
  await expect(gate.acquire()).rejects.toThrow('provider cooldown');
  await vi.advanceTimersByTimeAsync(120_000);
  await gate.acquire();
});

it('stops a sustained refusal and can resume after the quiet period', async () => {
  vi.useFakeTimers({ now: 0 });
  const gate = createNwsRequestGate();
  const forbidden = new Response(null, { status: 403 });
  for (let wave = 0; wave < 3; wave++) {
    await gate.acquire();
    gate.observe(forbidden, Date.now());
    if (wave < 2) await vi.advanceTimersByTimeAsync(5000);
  }
  await expect(gate.acquire()).rejects.toThrow('provider cooldown');
  await vi.advanceTimersByTimeAsync(60_000);
  await gate.acquire();
  gate.observe(new Response(null, { status: 200 }), Date.now());
});

it('holds the scheduled queue through one sustained refusal and resumes at the original pace', async () => {
  vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
  vi.useFakeTimers({ now: 0 });
  const gate = createNwsRequestGate();
  const refusal = new Response(null, { status: 403 });
  for (let wave = 0; wave < 3; wave++) {
    await gate.acquire();
    gate.observe(refusal, Date.now());
    if (wave < 2) await vi.advanceTimersByTimeAsync(5000);
  }
  const starts: number[] = [];
  const pending = Promise.allSettled(Array.from({ length: 548 }, async () => {
    await gate.acquire();
    starts.push(Date.now());
  }));
  await vi.advanceTimersByTimeAsync(59_999);
  expect(starts).toEqual([]);
  await vi.runAllTimersAsync();
  const results = await pending;
  expect(results.filter(r => r.status === 'rejected')).toHaveLength(0);
  expect(starts).toEqual(Array.from({ length: 548 }, (_, i) => 70_000 + 100 * i));
});

it('respects extended Retry-After and caps long waits across the whole scheduled refresh', async () => {
  vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
  vi.useFakeTimers({ now: 0 });
  const gate = createNwsRequestGate();
  const busy = new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
  gate.observe(busy, 0);
  const start = gate.acquire().then(() => Date.now(), () => -1);
  await vi.advanceTimersByTimeAsync(10_000);
  gate.observe(busy, 0);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await start).toBe(70_000);
  gate.observe(busy, Date.now());
  await expect(gate.acquire()).rejects.toThrow('provider cooldown');
  await expect(gate.acquire()).rejects.toThrow('provider cooldown');
  await vi.advanceTimersByTimeAsync(60_000);
  await gate.acquire();
});
