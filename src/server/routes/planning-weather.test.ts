import type { ServerResponse } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { getRiverWeather, listRivers, listScoredRivers } from '../../lib/rivers';
import { fetchNwsWeatherSnapshot } from '../../lib/nws';
import { forgetCache } from '../../lib/server-cache';
import { handleRiverDetail } from './public-rivers';

vi.mock('../../lib/nws', () => ({
  fetchNwsWeatherSnapshot: vi.fn(async () => ({ temperatureF: 55, observedAt: new Date().toISOString() })),
}));
vi.mock('../../lib/weather-error-logging', () => ({ reportWeatherFailure: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  forgetCache('weather:', { prefix: true });
});

function stallThreeDayRain() {
  vi.useFakeTimers();
  const request = vi.fn(async (url: string, { signal }: RequestInit) => {
    if (url.includes('24H')) return Response.json({ samples: [{ value: '25.4' }] });
    return new Promise<Response>((_, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason), { once: true });
    });
  });
  vi.stubGlobal('fetch', request);
  return request;
}

it('returns planning weather and the available rainfall before the route deadline', async () => {
  const river = listRivers().find(route => route.scoreEligibility === 'planning')!;
  const request = stallThreeDayRain();
  const response = { writeHead: vi.fn(), end: vi.fn() };
  const pending = handleRiverDetail(response as unknown as ServerResponse, 'planning-weather', true, river.slug);
  await vi.advanceTimersByTimeAsync(6_250);
  expect(response.end).toHaveBeenCalledOnce();
  await pending;
  const { result } = JSON.parse(response.end.mock.calls[0][0].toString());
  expect(result.liveData.weather.state).toBe('live');
  expect(result.weather).toMatchObject({ temperatureF: 55, recentRain24hIn: 1, recentRain72hIn: null });
  expect(request).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});

it('delivers planning details before the mobile timeout and uses late weather on refresh', async () => {
  vi.useFakeTimers();
  const river = listRivers().find(route => route.scoreEligibility === 'planning')!;
  vi.stubGlobal('fetch', async () => Response.json({ samples: [{ value: '25.4' }] }));
  const forecast = vi.mocked(fetchNwsWeatherSnapshot);
  const loadWeather = forecast.getMockImplementation()!;
  forecast.mockImplementationOnce(async (...args) => {
    await new Promise(resolve => setTimeout(resolve, 13_000));
    return loadWeather(...args);
  });
  const response = { writeHead: vi.fn(), end: vi.fn() };
  const detail = () => handleRiverDetail(response as unknown as ServerResponse, 'slow-forecast', true, river.slug);
  const pending = detail();
  // Allow three seconds of the mobile client's 12s budget for transport and body download.
  await vi.advanceTimersByTimeAsync(9_000);
  expect(response.end).toHaveBeenCalledOnce();
  await pending;
  expect(response.writeHead.mock.calls[0][1]['cache-control']).toBe('no-store');
  expect(JSON.parse(response.end.mock.calls[0][0].toString()).result).toMatchObject({
    river: { slug: river.slug }, weather: null, liveData: { weather: { state: 'unavailable' } },
  });
  await vi.advanceTimersByTimeAsync(4_000);
  await detail();
  expect(JSON.parse(response.end.mock.calls[1][0].toString()).result.weather.temperatureF).toBe(55);
  expect(response.writeHead.mock.calls[1][1]['cache-control']).toContain('s-maxage=');
});

it('keeps both ten-second attempts for scored weather even at a shared planning coordinate', async () => {
  const routes = listRivers();
  const river = listScoredRivers().find(scored => routes.some(route =>
    route.scoreEligibility === 'planning' && route.latitude === scored.latitude && route.longitude === scored.longitude
  ))!;
  const planning = routes.find(route => route.scoreEligibility === 'planning' &&
    route.latitude === river.latitude && route.longitude === river.longitude)!;
  const request = stallThreeDayRain();
  const short = getRiverWeather(planning.slug);
  await vi.advanceTimersByTimeAsync(6_250);
  expect(await short).toMatchObject({ recentRain24hIn: 1, recentRain72hIn: null });
  request.mockClear();
  const pending = getRiverWeather(river.slug);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(request).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(10_251);
  expect(request).toHaveBeenCalledTimes(3);
  expect(await pending).toMatchObject({ recentRain24hIn: 1, recentRain72hIn: null });
});
