import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import type { PluginsEnv } from './auth';
import { initializePluginTables, queryClient } from './db';
import { inboxController } from './modules/inbox/inbox.controller';
import { closeUnsubscribeRedisClient, preferencesController } from './modules/preferences/preferences.controller';

const port = Number(process.env.PLUGINS_PORT || 3001);

/**
 * Resolves the CORS Access-Control-Allow-Origin header value for plugins requests.
 * Fails closed (`''`) in production unless explicit origins or `*` are configured.
 */
export function createPluginsCorsOriginResolver(allowedOrigins: string | undefined, nodeEnv: string) {
  const allowSet = new Set(
    (allowedOrigins || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  return (origin: string): string => {
    if (allowSet.has('*')) return '*';
    if (allowSet.size > 0) return allowSet.has(origin) ? origin : '';
    return nodeEnv === 'production' ? '' : '*';
  };
}

/**
 * Redacts internal error details in production HTTP 500 responses.
 */
export function sanitizePluginsErrorMessage(rawMessage: string | undefined, nodeEnv: string): string {
  if (nodeEnv === 'production') return 'Internal server error';
  return rawMessage || 'Internal server error';
}

export interface CreatePluginsAppOptions {
  nodeEnv?: string;
  corsAllowedOrigins?: string;
  maxBodyBytes?: number;
}

export function parsePositiveIntEnv(raw: number | string | undefined, fallback: number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallback;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  }
  return fallback;
}

/**
 * Builds the standalone Hono application for `@convey/plugins`.
 */
export function createPluginsApp(options?: CreatePluginsAppOptions) {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const corsAllowedOrigins = options?.corsAllowedOrigins ?? process.env.CORS_ALLOWED_ORIGINS ?? '';
  const maxBodyBytes = parsePositiveIntEnv(options?.maxBodyBytes ?? process.env.MAX_BODY_BYTES, 1_048_576);
  const corsOriginResolver = createPluginsCorsOriginResolver(corsAllowedOrigins, nodeEnv);

  return new Hono<PluginsEnv>({ strict: false })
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
    .use(
      '*',
      bodyLimit({
        maxSize: maxBodyBytes,
        onError: (c) => c.json({ success: false, error: 'Payload too large' }, 413),
      }),
    )
    .onError((err, c) => {
      console.error('Unhandled error in Plugins Service:', err);
      return c.json({ success: false, error: sanitizePluginsErrorMessage(err.message, nodeEnv) }, 500);
    })
    .notFound((c) => c.json({ success: false, error: 'Route not found' }, 404))
    .get('/health', (c) =>
      c.json({
        status: 'ok',
        service: '@convey/plugins',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      }),
    )
    .route('/api/v1/plugins/preferences', preferencesController)
    .route('/api/v1/plugins/inbox', inboxController);
}

export const pluginsApp = createPluginsApp();

if (process.env.NODE_ENV !== 'test' && import.meta.main) {
  initializePluginTables()
    .then(() => {
      const server = Bun.serve({
        fetch: pluginsApp.fetch,
        port,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      console.log(`🧩 Convey Plugins Service running at http://localhost:${port}`);

      let shuttingDown = false;
      const shutdown = async (signal: string) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`Received ${signal}, shutting down Plugins Service...`);
        try {
          await Promise.race([server.stop(false), new Promise<void>((resolve) => setTimeout(resolve, 10_000))]);
        } catch (err) {
          console.error('Error stopping Plugins HTTP server:', err);
        }
        try {
          await Promise.allSettled([queryClient.end(), closeUnsubscribeRedisClient()]);
        } catch (err) {
          console.error('Error closing Plugins Service connections:', err);
        }
        process.exit(0);
      };

      process.on('SIGTERM', () => {
        void shutdown('SIGTERM');
      });
      process.on('SIGINT', () => {
        void shutdown('SIGINT');
      });
    })
    .catch((err) => {
      console.error('Fatal error during Plugins Service startup:', err);
      process.exit(1);
    });
}
