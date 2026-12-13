import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { PluginsEnv } from './auth';
import { initializePluginTables } from './db';
import { inboxController } from './modules/inbox/inbox.controller';
import { preferencesController } from './modules/preferences/preferences.controller';

const port = Number(process.env.PLUGINS_PORT || 3001);

export const pluginsApp = new Hono<PluginsEnv>({ strict: false })
  .use(
    '*',
    cors({
      origin: '*',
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
  .onError((err, c) => {
    console.error('Unhandled error in Plugins Service:', err);
    return c.json({ success: false, error: err.message || 'Internal server error' }, 500);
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

if (process.env.NODE_ENV !== 'test' && import.meta.main) {
  initializePluginTables()
    .then(() => {
      Bun.serve({
        fetch: pluginsApp.fetch,
        port,
        hostname: '0.0.0.0',
        reusePort: true,
        idleTimeout: 0,
      });
      console.log(`🧩 Convey Plugins Service running at http://localhost:${port}`);
    })
    .catch((err) => {
      console.error('Fatal error during Plugins Service startup:', err);
      process.exit(1);
    });
}
