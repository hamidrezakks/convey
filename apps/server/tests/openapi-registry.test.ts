import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { buildOpenApiDocument, renderScalarHtml, withOpenApi } from '../src/openapi/registry';

describe('OpenAPI Hono Registry & Assembler', () => {
  it('assembles OpenAPI 3.1 paths from mounted Hono sub-apps and skips middleware and /swagger routes', () => {
    const noopMiddleware = createMiddleware(async (_c, next) => {
      await next();
    });

    const sub = new Hono({ strict: false }).use('*', noopMiddleware).get(
      '/:id',
      withOpenApi(
        {
          tags: ['Items'],
          summary: 'Fetch item',
          headers: {
            'x-custom-id': { description: 'Custom correlation ID', schema: { type: 'string' }, required: false },
          },
          responses: { '200': { description: 'OK' } },
        },
        (c) => c.json({ id: c.req.param('id') }),
      ),
    );

    const root = new Hono({ strict: false })
      .get('/swagger', (c) => c.html(renderScalarHtml('/swagger/json')))
      .get('/swagger/json', (c) => c.json({}))
      .route('/v1/items', sub);

    const doc = buildOpenApiDocument(root);
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths['/swagger']).toBeUndefined();
    expect(doc.paths['/swagger/json']).toBeUndefined();

    const itemOp = doc.paths['/v1/items/{id}']?.get as {
      summary?: string;
      parameters?: Array<{ name: string; in: string }>;
    };
    expect(itemOp).toBeDefined();
    expect(itemOp.summary).toBe('Fetch item');
    expect(itemOp.parameters?.some((p) => p.name === 'id' && p.in === 'path')).toBe(true);
    expect(itemOp.parameters?.some((p) => p.name === 'x-custom-id' && p.in === 'header')).toBe(true);
  });

  it('renders Scalar UI HTML pointing at /swagger/json', () => {
    const html = renderScalarHtml('/swagger/json');
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html).toContain('data-url="/swagger/json"');
  });
});
