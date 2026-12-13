import { createMiddleware } from 'hono/factory';
import { Counter, Histogram, type Registry } from 'prom-client';

const SUPPORTED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export function createHttpMetrics(registry: Registry) {
  const requests = new Counter({
    name: 'convey_http_requests_total',
    help: 'Completed HTTP requests',
    labelNames: ['method', 'path', 'status'],
    registers: [registry],
  });
  const duration = new Histogram({
    name: 'convey_http_request_duration_seconds',
    help: 'HTTP response latency; not provider delivery latency',
    labelNames: ['method', 'path'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  const middleware = createMiddleware(async (c, next) => {
    const method = SUPPORTED_METHODS.has(c.req.method) ? c.req.method : 'OTHER';
    const concreteRoute = c.req.matchedRoutes.findLast((route) => route.handler.length < 2);
    const path = concreteRoute?.path || '__unmatched__';
    const started = performance.now();
    let status = 500;
    try {
      await next();
      status = c.res.status;
    } finally {
      requests.inc({ method, path, status: String(status) });
      duration.observe({ method, path }, (performance.now() - started) / 1000);
    }
  });

  return { requests, duration, middleware };
}
