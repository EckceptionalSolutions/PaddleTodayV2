import { ServerResponse, type IncomingMessage } from 'node:http';
import { BasicTracerProvider, InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { expect, it, vi } from 'vitest';

it('exports only route families and outcomes through the installed OTel SDK', async () => {
  vi.stubEnv('DISABLE_REQUEST_TELEMETRY', '1');
  const { observeRequest, endpointFamily } = await import('./telemetry');
  vi.unstubAllEnvs();
  expect(endpointFamily('/api/river-groups/private.json?token=hidden')).toBe('/api/river-groups');
  expect(endpointFamily('/api/weekend/summary.json?city=hidden')).toBe('/api/weekend/summary.json');
  const exporter = new InMemorySpanExporter();
  const provider = new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] });
  const tracer = provider.getTracer('test');
  const marker = 'secret point 44.954321';
  for (const [target, code, method] of [
    ['/api/mobile/summary.json?latitude=44.954321&city=' + encodeURIComponent(marker), 200, 'GET'],
    ['/api/trips/' + marker + '#share', 403, 'POST'],
    ['/api/account/' + encodeURIComponent(marker), 502, 'HEAD'],
    ['http://[bad/' + marker, 400, marker],
    ['/api/route-contributions?image=' + marker, 0, 'PUT'],
  ] as const) {
    const response = new ServerResponse({ method } as IncomingMessage);
    Object.assign(response, { custom: { token: marker, nested: [new Error(marker)] } });
    response.setHeader('referer', marker);
    response.statusCode = code;
    Object.defineProperty(response, 'writableFinished', { value: !!code });
    observeRequest(target, response, tracer);
    if (code) response.emit('finish');
    response.emit('close');
  }
  await provider.forceFlush();
  const spans = exporter.getFinishedSpans();
  expect(spans.map(s => s.name)).toEqual(['/api/mobile/summary.json', '/api/trips', '/api/account', '/other', '/api/route-contributions']);
  expect(spans.map(s => s.attributes['http.request.method'])).toEqual(['GET', 'POST', 'HEAD', '_OTHER', 'PUT']);
  expect(spans.map(s => s.attributes['http.response.status_code'])).toEqual([200, 403, 502, 400, undefined]);
  expect(spans[4].attributes['error.type']).toBe('interrupted');
  for (const { name, attributes, status, events, links, duration } of spans) {
    expect(JSON.stringify({ name, attributes, status, events, links, duration })).not.toMatch(/secret|44\.954321|latitude|referer|share|token|image/i);
    expect(events).toEqual([]);
    expect(links).toEqual([]);
    expect(duration).toHaveLength(2);
  }
  await provider.shutdown();
});
