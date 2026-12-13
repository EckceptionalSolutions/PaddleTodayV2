// Offline by default. --download fills missing files from the public USGS APIs.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { getRiverBySlug } from '../src/lib/rivers.ts';
import { isReviewedWaterStation } from '../src/lib/winter-rating.ts';
import { reviewMainstem } from './lib/temperature-path.mjs';

const [, , folder, option] = process.argv;
if (!folder || (option && option !== '--download')) throw Error('Supply a data directory and optional --download');
const rows = JSON.parse(readFileSync('docs/audits/temperature-network-2026-12-12.json', 'utf8'));
assert.equal(new Set(rows.map(x => x.slug)).size, 6);
assert.equal(rows.length, 6);
const base = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/';
if (option) mkdirSync(folder, { recursive: true });

async function feature(file, url) {
  const path = join(folder, file + '.json');
  if (!existsSync(path) && option) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error('USGS returned ' + response.status + ' for ' + file);
    const value = await response.json();
    assert.ok(value.type === 'Feature' || value.type === 'FeatureCollection');
    writeFileSync(path, JSON.stringify(value), { flag: 'wx' });
    await pause(1000);
  }
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (data.links?.some(link => link.rel === 'next')) throw Error('Partial response for ' + file);
  return data;
}

const point = access => [access.longitude, access.latitude];
for (const row of rows) {
  const { site, slug } = row;
  assert.match(site, /^\d+$/);
  const id = 'USGS-' + site;
  const river = getRiverBySlug(slug);
  assert.equal(river.gaugeSource.siteId, site, slug);
  assert.ok(isReviewedWaterStation(river, 'usgs-' + site), slug);
  const station = await feature(site + '-meta', base + 'monitoring-locations/items/' + id + '?f=json');
  assert.equal(station.properties.id, id);
  assert.equal(station.properties.monitoring_location_name, row.name);
  assert.equal(station.properties.site_type_code, 'ST');
  assert.equal(station.properties.state_name, river.state);
  assert.equal(station.geometry.type, 'Point');
  assert.deepEqual(station.geometry.coordinates, row.position);

  const filter = '/items?monitoring_location_id=' + id + '&parameter_code=00010';
  const series = await feature(site + '-series', base + 'time-series-metadata' + filter + '&f=json&limit=100');
  const active = series.features.filter(({ properties: p }) => p.computation_period_identifier === 'Points'
    && p.primary === 'Primary' && p.parameter_code === '00010' && p.monitoring_location_id === id);
  assert.equal(active.length, 1);
  const sensor = active[0].properties;
  assert.equal(sensor.id, row.series);
  assert.equal(sensor.statistic_id, '00011');
  assert.equal(sensor.computation_identifier, 'Instantaneous');
  assert.equal(sensor.unit_of_measure, 'degC');
  assert.ok(!sensor.sublocation_identifier);
  const values = await feature(site + '-samples', base + 'continuous' + filter +
    '&time=2026-12-12T13:00:00Z/2026-12-12T17:17:00Z&f=json&limit=100');
  const samples = values.features.filter(({ properties: p }) => Date.parse(p.time) === Date.parse(row.observed)
    && p.monitoring_location_id === id && p.time_series_id === row.series && p.parameter_code === '00010');
  assert.equal(samples.length, 1);
  const sample = samples[0].properties;
  assert.ok(sample.value != null && String(sample.value).trim() && !sample.qualifier);
  assert.equal(sample.unit_of_measure, 'degC');
  assert.equal(sample.statistic_id, '00011');
  assert.equal(Number(sample.value), row.celsius);
  assert.equal(Number((row.celsius * 1.8 + 32).toFixed(2)), row.fahrenheit);
  assert.deepEqual(samples[0].geometry.coordinates, row.position);

  const lines = mode => feature(site + '-' + mode, 'https://api.water.usgs.gov/nldi/linked-data/nwissite/' +
    id + '/navigation/' + mode + '/flowlines?distance=100&f=json');
  const up = await lines('UM');
  const down = await lines('DM');
  const result = reviewMainstem(up.features, down.features, point(river.putIn), row.position, point(river.takeOut));
  assert.deepEqual(result, { flowlines: row.flowlines, meters: row.meters }, slug);
  console.log('Verified', slug, id, row.observed);
}
