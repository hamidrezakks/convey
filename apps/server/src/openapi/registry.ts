import type { Context, Env, Hono, Input } from 'hono';
import { inspectRoutes } from 'hono/dev';
import type { AppEnv } from '../http/env';
import {
  OpenAPIComponentsSchemas,
  OpenAPIInfo,
  OpenAPISecuritySchemes,
  OpenAPIServers,
  OpenAPITags,
} from './openapi.docs';

export type OpenApiOperationDoc = Record<string, unknown>;

const routeDocs = new WeakMap<object, OpenApiOperationDoc>();

export function withOpenApi<P extends string, E extends Env = AppEnv, I extends Input = Record<string, never>>(
  doc: OpenApiOperationDoc,
  handler: (c: Context<E, P, I>) => Response | Promise<Response>,
): (c: Context<E, P, I>) => Response | Promise<Response> {
  routeDocs.set(handler, doc);
  return handler;
}

function toOpenApiPath(honoPath: string): string {
  return honoPath.replace(/:([^/]+)/g, '{$1}');
}

function extractPathParameters(honoPath: string): Array<Record<string, unknown>> {
  const params: Array<Record<string, unknown>> = [];
  const matches = honoPath.matchAll(/:([^/]+)/g);
  for (const match of matches) {
    params.push({
      name: match[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    });
  }
  return params;
}

function convertHeadersToParameters(headersObj: unknown): Array<Record<string, unknown>> {
  if (!headersObj || typeof headersObj !== 'object') return [];
  return Object.entries(headersObj as Record<string, Record<string, unknown>>).map(([name, spec]) => ({
    name,
    in: 'header',
    required: Boolean(spec.required),
    description: spec.description,
    schema: spec.schema ?? { type: 'string' },
  }));
}

function inferTagFromPath(path: string): string {
  if (path.startsWith('/v1/messages')) return 'Messages';
  if (path.startsWith('/v1/batches')) return 'Batches';
  if (path.startsWith('/v1/dlq')) return 'Dead Letter Queue (DLQ)';
  if (path.startsWith('/v1/suppressions')) return 'Suppressions';
  if (
    path.startsWith('/v1/webhooks') ||
    path.startsWith('/v1/webhook-subscriptions') ||
    path.startsWith('/v1/t/') ||
    path.startsWith('/v1/receipts')
  ) {
    return 'Webhooks';
  }
  if (path.startsWith('/v1/sandbox')) return 'Sandbox';
  if (path.startsWith('/v1/admin')) return 'Admin & Mission Control';
  if (path.startsWith('/v1/templates')) return 'Templates';
  return 'Health & Observability';
}

export function buildOpenApiDocument<E extends Env>(app: Hono<E>) {
  const paths: Record<string, Record<string, unknown>> = {};
  const inspected = inspectRoutes(app);

  for (let i = 0; i < inspected.length; i++) {
    const route = inspected[i];
    const rawRoute = app.routes[i];
    if (route.isMiddleware) continue;
    if (route.path === '/swagger' || route.path === '/swagger/json') continue;

    const method = route.method.toLowerCase();
    if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(method)) continue;

    const openApiPath = toOpenApiPath(route.path);
    const stored = (rawRoute ? routeDocs.get(rawRoute.handler) : undefined) ?? {};
    const { headers: rawHeaders, ...rest } = stored;

    const existingParams = Array.isArray(rest.parameters) ? (rest.parameters as Array<Record<string, unknown>>) : [];
    const headerParams = convertHeadersToParameters(rawHeaders);
    const pathParams = extractPathParameters(route.path).filter(
      (param) => !existingParams.some((existing) => existing.in === 'path' && existing.name === param.name),
    );
    const combinedParams = [...pathParams, ...headerParams, ...existingParams];

    const operation: Record<string, unknown> = {
      tags: [inferTagFromPath(route.path)],
      summary: `${route.method} ${route.path}`,
      responses: { '200': { description: 'OK' } },
      ...rest,
    };

    if (combinedParams.length > 0) {
      operation.parameters = combinedParams;
    }

    paths[openApiPath] ??= {};
    paths[openApiPath][method] = operation;
  }

  return {
    openapi: '3.1.0',
    info: OpenAPIInfo,
    servers: OpenAPIServers,
    tags: OpenAPITags,
    paths,
    components: {
      schemas: OpenAPIComponentsSchemas,
      securitySchemes: OpenAPISecuritySchemes,
    },
  };
}

export function renderScalarHtml(specUrl = '/swagger/json'): string {
  return `<!doctype html>
<html>
  <head>
    <title>Convey API Reference</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <script id="api-reference" data-url="${specUrl}"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`;
}
