import { afterEach, expect, it, vi } from 'vitest';
import { createNwsRequestGate } from './nws-request-gate';

afterEach(() => vi.useRealTimers());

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
