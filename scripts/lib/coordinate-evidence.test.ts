import { expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { encodeEvidence, optionalEvidence, readEvidence } from './coordinate-evidence';

it('preserves the report schema and UTF-8 formatting for existing readers', () => {
  const report = { providers: [{ name: 'Rivière' }], items: [{ id: 1, coordinates: [42.5, -96] }] };
  expect(gunzipSync(encodeEvidence(report)).toString()).toBe(JSON.stringify(report, null, 2) + '\n');
  expect(optionalEvidence('tmp/missing-provider-fixture.gz')).toBeUndefined();
  expect(() => optionalEvidence('package.json')).toThrow();
});

it('can read the complete checked-in inventory', () => {
  const report = readEvidence<{ itemCount: number; items: unknown[]; providers: unknown[] }>();
  expect(report.providers.length).toBeGreaterThan(0);
  expect(report.itemCount).toBeGreaterThan(0);
  expect(report.items.length).toBe(report.itemCount);
}, 20_000);
