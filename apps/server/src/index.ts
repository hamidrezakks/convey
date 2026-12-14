import { type Context, Hono } from 'hono';
import { cors } from 'hono/cors';
import { Counter, Histogram, Registry } from 'prom-client';
import { bootstrapService } from './bootstrap';
import { env } from './config/env';
import { queryClient } from './db';
import type { AppEnv } from './http/env';
import {
  createBodyLimitMiddleware,
  createCorsOriginResolver,
  createIngressRateLimiter,
  sanitizeServerErrorMessage,
  verifyMetricsAuth,
} from './http/security';
import { adminController } from './modules/admin/admin.controller';
import { verifyApiAuth } from './modules/auth/auth.middleware';
import { batchesController } from './modules/messaging/batches.controller';
import { dlqController } from './modules/messaging/dlq.controller';
import { messagingController } from './modules/messaging/messaging.controller';
import { sandboxController } from './modules/messaging/sandbox.controller';
import { providerCircuitBreaker } from './modules/providers/core/circuit-breaker';
import { suppressionsController } from './modules/suppressions/suppressions.controller';
import { templatesController } from './modules/templates/templates.controller';
import { webhookSubscriptionsController } from './modules/webhooks/webhook-subscriptions.controller';
import { webhooksController } from './modules/webhooks/webhooks.controller';
import { buildOpenApiDocument, ObservabilityDocs, renderScalarHtml, withOpenApi } from './openapi';
import { redisClient } from './queues/connection';
import { createHttpMetrics } from './utils/http-metrics';
import { logger } from './utils/logger';
import { createOperationalMetrics } from './utils/operational-metrics';
import { appReadiness } from './utils/readiness';
import { shutdownOrchestrator } from './utils/shutdown';
import { TraceContext } from './utils/trace-context';

// Prometheus Metrics Registry
export const metricsRegistry = new Registry();

const httpMetrics = createHttpMetrics(metricsRegistry);
const refreshOperationalMetrics = createOperationalMetrics(metricsRegistry);
export const httpRequestsTotal = httpMetrics.requests;
export const httpRequestDuration = httpMetrics.duration;

export const messagesAcceptedTotal = new Counter({
  name: 'convey_messages_accepted_total',
  help: 'Total messages accepted for asynchronous dispatch',
  labelNames: ['team', 'category', 'priority'],
  registers: [metricsRegistry],
});

export const dlqReplaysTotal = new Counter({
  name: 'convey_dlq_replays_total',
  help: 'Total failed messages replayed via DLQ',
  labelNames: ['team'],
  registers: [metricsRegistry],
});

export const circuitTripsTotal = new Counter({
  name: 'convey_circuit_breaker_trips_total',
  help: 'Total provider circuit breaker trip events',
  labelNames: ['providerId', 'state'],
  registers: [metricsRegistry],
});

export const whatsappSessionOptimizationsTotal = new Counter({
  name: 'convey_whatsapp_session_optimizations_total',
  help: 'Total WhatsApp template messages converted to zero-cost plain text session messages',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

export const whatsappSessionInboundTotal = new Counter({
  name: 'convey_whatsapp_session_inbound_total',
  help: 'Total inbound WhatsApp customer messages extending 24-hour service windows',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

export const providerProxyRequestsTotal = new Counter({
  name: 'convey_provider_proxy_requests_total',
  help: 'Total outbound requests executed through transport proxies',
  labelNames: ['providerId', 'proxyType', 'status'],
  registers: [metricsRegistry],
});

export const providerProxyDuration = new Histogram({
  name: 'convey_provider_proxy_duration_seconds',
  help: 'Latency of outbound requests routed via transport proxies',
  labelNames: ['providerId', 'proxyType'],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export const providerProxyErrorsTotal = new Counter({
  name: 'convey_provider_proxy_errors_total',
  help: 'Total errors encountered during proxy transport execution',
  labelNames: ['providerId', 'proxyType', 'errorCode'],
  registers: [metricsRegistry],
});

export const whatsappSessionCostSavedUsdTotal = new Counter({
  name: 'convey_whatsapp_session_cost_saved_usd_total',
  help: 'Total estimated USD saved by optimizing template messages to session text messages',
  labelNames: ['providerId'],
  registers: [metricsRegistry],
});

let cachedOpenApiJson: string | undefined;

const corsOriginResolver = createCorsOriginResolver(env.CORS_ALLOWED_ORIGINS, env.NODE_ENV);
const defaultBodyLimit = createBodyLimitMiddleware(env.MAX_BODY_BYTES);
const bulkBodyLimit = createBodyLimitMiddleware(env.MAX_BULK_BODY_BYTES);

const isBulkMessagePath = (path: string) => path === '/v1/messages/bulk' || path === '/v1/messages/bulk/';

function handleServerError(err: Error, c: Context<AppEnv>) {
  logger.error('HTTP', `Unhandled request error on ${c.req.method} ${c.req.path}: ${err.message}`, err);
  const traceHeader = c.get('traceHeader') || TraceContext.formatHeader(TraceContext.extractOrCreate(c.req.header()));
  return c.json(
    {
      error: {
        code: 'SERVER_ERROR',
        message: sanitizeServerErrorMessage(err.message, env.NODE_ENV),
      },
    },
    500,
    { traceparent: traceHeader },
  );
}

function handleNotFound(c: Context<AppEnv>) {
  return c.json(
    {
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    },
    404,
  );
}

const healthHandler = withOpenApi(ObservabilityDocs.health, async () => {
  let dbStatus = 'disconnected';
  let redisStatus = 'disconnected';

  try {
    await queryClient.unsafe('SELECT 1');
    dbStatus = 'connected';
  } catch {
    dbStatus = 'error';
  }

  try {
    await redisClient.ping();
    redisStatus = 'connected';
  } catch {
    redisStatus = 'error';
  }

  const currentReadiness = appReadiness.getStatus();
  const isHealthy = dbStatus === 'connected' && redisStatus === 'connected';
  const statusCode = isHealthy && (env.NODE_ENV === 'test' || currentReadiness.ready) ? 200 : 503;

  return new Response(
    JSON.stringify({
      status: isHealthy ? 'ok' : 'degraded',
      ready: currentReadiness.ready,
      uptime: process.uptime(),
      db: dbStatus,
      redis: redisStatus,
      partitions: currentReadiness.partitions,
      circuitBreakers: providerCircuitBreaker.getCounts(),
      configuredProvidersCount: currentReadiness.configuredProvidersCount,
      configuredProvidersByChannel: currentReadiness.configuredProvidersByChannel,
      timestamp: new Date().toISOString(),
    }),
    { status: statusCode, headers: { 'Content-Type': 'application/json' } },
  );
});

const readinessHandler = withOpenApi(ObservabilityDocs.readiness, () => {
  const status = appReadiness.getStatus();
  const statusCode = status.ready ? 200 : 503;

  return new Response(
    JSON.stringify({
      ready: status.ready,
      uptime: process.uptime(),
      checks: {
        db: status.db,
        redis: status.redis,
        partitions: status.partitions,
      },
      circuitBreakers: {
        counts: providerCircuitBreaker.getCounts(),
        statuses: providerCircuitBreaker.getAllStatus(),
      },
      providers: {
        configuredCount: status.configuredProvidersCount,
        byChannel: status.configuredProvidersByChannel,
      },
      workers: status.activeWorkers,
      bootstrappedAt: status.bootstrappedAt,
      timestamp: new Date().toISOString(),
    }),
    { status: statusCode, headers: { 'Content-Type': 'application/json' } },
  );
});

const livenessHandler = withOpenApi(ObservabilityDocs.liveness, () => {
  return new Response(
    JSON.stringify({
      status: 'alive',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});

const metricsHandler = withOpenApi(ObservabilityDocs.metrics, async (c: Context<AppEnv>) => {
  if (!verifyMetricsAuth(c.req.header('authorization'), env.METRICS_AUTH_TOKEN)) {
    return c.json(
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
        },
      },
      401,
    );
  }
  await refreshOperationalMetrics();
  const metrics = await metricsRegistry.metrics();
  return new Response(metrics, {
    status: 200,
    headers: { 'Content-Type': metricsRegistry.contentType },
  });
});

function mountObservabilityRoutes(targetApp: Hono<AppEnv>) {
  return targetApp
    .onError(handleServerError)
    .notFound(handleNotFound)
    .get('/health', healthHandler)
    .get('/health/readiness', readinessHandler)
    .get('/health/liveness', livenessHandler)
    .get('/metrics', metricsHandler);
}

/** Creates the minimal HTTP app exposed when `CONVEY_ROLE=worker` (health/readiness/liveness/metrics only). */
export function createWorkerProbeApp(): Hono<AppEnv> {
  return mountObservabilityRoutes(new Hono<AppEnv>({ strict: false }));
}

const app = mountObservabilityRoutes(
  new Hono<AppEnv>({ strict: false })
    .use('*', async (c, next) => {
      const traceCtx = TraceContext.extractOrCreate(c.req.header());
      c.set('traceCtx', traceCtx);
      c.set('traceHeader', TraceContext.formatHeader(traceCtx));
      await next();
    })
    .use('*', httpMetrics.middleware)
    .use(
      '*',
      cors({
        origin: corsOriginResolver,
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
        allowHeaders: [
          'Content-Type',
          'Authorization',
          'x-api-key',
          'traceparent',
          'x-convey-sandbox',
          'x-convey-environment',
        ],
      }),
    )
    .use('*', async (c, next) => (isBulkMessagePath(c.req.path) ? bulkBodyLimit(c, next) : defaultBodyLimit(c, next)))
    .use(
      '/v1/webhooks/*',
      createIngressRateLimiter({
        bucket: 'webhooks',
        limitPerMinute: env.INGRESS_RATE_LIMIT_PER_MIN,
        getLimit: () => env.INGRESS_RATE_LIMIT_PER_MIN,
      }),
    )
    .use(
      '/v1/t/*',
      createIngressRateLimiter({
        bucket: 'tracking',
        limitPerMinute: env.INGRESS_RATE_LIMIT_PER_MIN,
        getLimit: () => env.INGRESS_RATE_LIMIT_PER_MIN,
      }),
    ),
)
  .get('/v1/auth/session', async (c) => {
    const auth = await verifyApiAuth(c.req.header());
    return (
      auth.errorResponse ||
      Response.json({
        tenantId: auth.tenantId,
        team: auth.team,
        keyName: auth.keyName,
        role: auth.role,
        scope: auth.scope,
        isSandbox: auth.isSandbox,
      })
    );
  })
  .route('/v1/messages', messagingController)
  .route('/v1/admin', adminController)
  .route('/v1', webhooksController)
  .route('/v1/dlq', dlqController)
  .route('/v1/sandbox', sandboxController)
  .route('/v1/suppressions', suppressionsController)
  .route('/v1/templates', templatesController)
  .route('/v1/webhook-subscriptions', webhookSubscriptionsController)
  .route('/v1/batches', batchesController);

app.get('/swagger', (c) => {
  if (!env.ENABLE_SWAGGER) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404);
  }
  return c.html(renderScalarHtml('/swagger/json'));
});
app.get('/swagger/json', (c) => {
  if (!env.ENABLE_SWAGGER) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404);
  }
  cachedOpenApiJson ??= JSON.stringify(buildOpenApiDocument(app));
  return new Response(cachedOpenApiJson, {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});

if (env.NODE_ENV !== 'test' && import.meta.main) {
  const activeApp = env.CONVEY_ROLE === 'worker' ? createWorkerProbeApp() : app;
  shutdownOrchestrator.registerSignalListeners();
  bootstrapService(env.CONVEY_ROLE)
    .then(() => {
      const server = Bun.serve({
        fetch: activeApp.fetch,
        port: env.PORT,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      shutdownOrchestrator.setServer(server);
      logger.info('Server', `🚀 Convey Service (${env.CONVEY_ROLE}) is running at http://localhost:${env.PORT}`);
      if (env.CONVEY_ROLE !== 'worker') {
        logger.info('Server', `📚 OpenAPI Documentation available at http://localhost:${env.PORT}/swagger`);
      }
    })
    .catch((err) => {
      logger.error('Bootstrap', 'Fatal error during Convey Service bootstrap', { error: err.message });
      process.exit(1);
    });
}

export { app };
