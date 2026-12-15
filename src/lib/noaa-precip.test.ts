import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchJson } from './http';
import { convertMrmsSampleToInches } from './noaa-precip';
import { fetchNwsWeatherSnapshot } from './nws';
import { fetchWeatherSnapshot } from './weather';
import { reportWeatherFailure } from './weather-error-logging';

vi.mock('./http', () => ({ fetchJson: vi.fn() }));
vi.mock('./nws', () => ({ fetchNwsWeatherSnapshot: vi.fn() }));
vi.mock('./weather-error-logging', () => ({ reportWeatherFailure: vi.fn() }));

describe('NOAA rainfall in weather snapshots', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fetchNwsWeatherSnapshot).mockResolvedValue({ temperatureF: 53 } as Awaited<ReturnType<typeof fetchNwsWeatherSnapshot>>);
  });

  it.each([
    ['24H', null, 1],
    ['72H', 0, null],
  ] as const)('keeps the other reading when %s fails', async (missing, recentRain24hIn, recentRain72hIn) => {
    const error = new Error('HTTP 502');
    vi.mocked(fetchJson).mockImplementation(async url => {
      const layer = new URL(url).searchParams.get('mosaicRule')!;
      if (layer.includes(missing)) throw error;
      return { samples: [{ value: layer.includes('24H') ? '0' : '25.4' }] };
    });
    expect(await fetchWeatherSnapshot(44, -90)).toMatchObject({
      temperatureF: 53, recentRain24hIn, recentRain72hIn, rainfallSource: 'NOAA MRMS QPE',
    });
    expect(fetchJson).toHaveBeenCalledTimes(2);
    expect(reportWeatherFailure).toHaveBeenCalledTimes(1);
    expect(reportWeatherFailure).toHaveBeenCalledWith('noaa-precip-partial', expect.any(String), error);
  });

  it('does not report a blank sample as a measured zero', async () => {
    vi.mocked(fetchJson).mockResolvedValueOnce({ samples: [{ value: ' ' }] })
      .mockResolvedValueOnce({ samples: [{ value: '25.4' }] });
    expect(await fetchWeatherSnapshot(44, -90)).toMatchObject({
      recentRain24hIn: null, recentRain72hIn: 1, rainfallSource: 'NOAA MRMS QPE',
    });
  });

  it('keeps the forecast and logs once when neither request succeeds', async () => {
    vi.mocked(fetchJson).mockRejectedValue(new Error('HTTP 503'));
    expect(await fetchWeatherSnapshot(44, -90)).toMatchObject({
      temperatureF: 53, recentRain24hIn: null, recentRain72hIn: null, rainfallSource: null,
    });
    expect(reportWeatherFailure).toHaveBeenCalledTimes(1);
    expect(reportWeatherFailure).toHaveBeenCalledWith('noaa-precip', expect.any(String), expect.any(Error));
  });
});

describe('convertMrmsSampleToInches', () => {
  it('converts MRMS sample values from millimeters to inches', () => {
    expect(convertMrmsSampleToInches(25.4)).toBeCloseTo(1, 6);
    expect(convertMrmsSampleToInches(14.4)).toBeCloseTo(0.566929, 6);
    expect(convertMrmsSampleToInches(33)).toBeCloseTo(1.299213, 6);
  });
});
