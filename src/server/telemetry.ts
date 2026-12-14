import { AzureMonitorTraceExporter } from '@azure/monitor-opentelemetry-exporter';
import { ROOT_CONTEXT, SpanKind, SpanStatusCode, type Tracer } from '@opentelemetry/api';
import { BasicTracerProvider, BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import type { ServerResponse } from 'node:http';

const httpMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE']);

const endpoints = [
  '/api/mobile/catalog.json', '/api/mobile/summary.json', '/api/mobile/weekend.json',
  '/api/mobile/search-index.json', '/api/rivers/summary.json', '/api/rivers/explore.json',
  '/api/river-groups', '/api/weekend/summary.json',
  '/api/rivers', '/api/mobile', '/api/trips', '/api/account', '/api/alerts',
  '/api/notification-subscriptions', '/api/route-contributions', '/api/admin',
  '/api/health', '/health', '/api',
];

export function endpointFamily(target: string | undefined) {
  const path = target?.split(/[?#]/, 1)[0];
  return endpoints.find(p => path === p || path?.startsWith(p + '/')) ?? '/other';
}

// An isolated provider has no HTTP, console, exception, baggage or log capture.
// The collector never receives an incoming request object or an arbitrary path.
function requestTracer(): Tracer | undefined {
  const connectionString = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING?.trim();
  if (!connectionString || process.env.DISABLE_REQUEST_TELEMETRY === '1') return;
  try {
    const exporter = new AzureMonitorTraceExporter({ connectionString, disableOfflineStorage: true });
    const provider = new BasicTracerProvider({ spanProcessors: [new BatchSpanProcessor(exporter)] });
    return provider.getTracer('paddletoday-api');
  } catch {
    console.warn('[telemetry] Request tracing unavailable');
  }
}

const requestTelemetry = requestTracer();

export function observeRequest(target: string | undefined, response: ServerResponse, tracer = requestTelemetry) {
  if (!tracer) return;
  try {
    const family = endpointFamily(target);
    // Azure maps the response status only for spans with an HTTP method.
    const method = response.req.method;
    const span = tracer.startSpan(family, {
      kind: SpanKind.SERVER,
      attributes: {
        'http.route': family,
        'http.request.method': method && httpMethods.has(method) ? method : '_OTHER',
      },
    }, ROOT_CONTEXT);
    const finish = () => {
      response.off('finish', finish);
      response.off('close', finish);
      const status = response.statusCode;
      if (response.writableFinished && Number.isInteger(status) && status >= 100 && status <= 599) {
        span.setAttribute('http.response.status_code', status);
        span.setAttribute('http.status_code', status);
        if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
      } else {
        span.setAttribute('error.type', 'interrupted');
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      span.end();
    };
    response.once('finish', finish);
    response.once('close', finish);
  } catch { /* Optional instrumentation must not affect requests. */ }
}
