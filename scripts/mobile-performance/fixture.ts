import fixture from '../../tests/mobile-web/fixtures/route-detail.json' with { type: 'json' };

const slug = fixture.result.river.slug;
export const location = { latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' as const };
export const rivers = Array.from({ length: 420 }, (_, i) => ({
  ...fixture.result, score: 70 + (i * 37 % 25), readiness: { ...fixture.result.readiness, status: 'ready' },
  river: { ...fixture.result.river, latitude: location.latitude + (i % 30) / 50,
    slug: i ? 'test-' + i : slug, name: i ? 'Test River ' + i : 'Rice Creek', riverId: 'river-' + i },
  summary: { cardText: 'Local fixture', shortExplanation: 'Test conditions', gaugeNow: 'QA' },
}));
