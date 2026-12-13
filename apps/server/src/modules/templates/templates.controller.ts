import type { CreateTemplateRequest, CreateTemplateVersionRequest, RenderTemplateRequest } from '@convey/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../http/env';
import { parseJsonBody, parseQuery } from '../../http/validation';
import { requireAuth } from '../auth/auth.middleware';
import { TemplatesService } from './templates.service';

const CreateTemplateSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().optional(),
  category: z.enum(['transactional', 'marketing', 'alert']).optional(),
  defaultLocale: z.string().default('en-US'),
  initialVersion: z
    .object({
      version: z.string(),
      channels: z.record(z.string(), z.unknown()),
      schema: z.record(z.string(), z.unknown()).optional(),
      translations: z.record(z.string(), z.unknown()).optional(),
      changeSummary: z.string().optional(),
    })
    .optional(),
});

const ListTemplatesQuerySchema = z.object({
  environment: z.string().default('production'),
});

const CreateVersionSchema = z.object({
  version: z.string(),
  channels: z.record(z.string(), z.unknown()),
  schema: z.record(z.string(), z.unknown()).optional(),
  translations: z.record(z.string(), z.unknown()).optional(),
  changeSummary: z.string().optional(),
  publishImmediately: z.boolean().default(false),
});

const PublishVersionSchema = z.object({
  version: z.string(),
});

const RenderTemplateSchema = z.object({
  templateSlug: z.string().optional(),
  version: z.string().optional(),
  templateSpec: z.record(z.string(), z.unknown()).optional(),
  channel: z.string(),
  variables: z.record(z.string(), z.unknown()).optional(),
  locale: z.string().optional(),
  recipient: z.record(z.string(), z.unknown()).optional(),
});

const PartialSchema = z.object({
  name: z.string(),
  content: z.string(),
});

export const templatesController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('shared-config'))
  .post('/', async (c) => {
    const parsed = await parseJsonBody(c, CreateTemplateSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const template = await TemplatesService.createTemplate({
        tenantId: auth.tenantId,
        team: auth.team,
        request: parsed.data as unknown as CreateTemplateRequest,
        author: auth.team,
      });

      return c.json({ success: true, template }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/', async (c) => {
    const parsed = parseQuery(c, ListTemplatesQuerySchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    const templates = await TemplatesService.listTemplates(auth.tenantId, auth.team, parsed.data.environment);
    return c.json({ success: true, templates });
  })
  // Static routes MUST precede /:slug
  .post('/render', async (c) => {
    const parsed = await parseJsonBody(c, RenderTemplateSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const rendered = await TemplatesService.renderTemplate({
        tenantId: auth.tenantId,
        team: auth.team,
        request: parsed.data as unknown as RenderTemplateRequest,
      });

      return c.json({ success: true, rendered });
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .post('/partials', async (c) => {
    const parsed = await parseJsonBody(c, PartialSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const partial = await TemplatesService.createOrUpdatePartial({
        tenantId: auth.tenantId,
        team: auth.team,
        name: parsed.data.name,
        content: parsed.data.content,
      });

      return c.json({ success: true, partial }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/partials', async (c) => {
    const auth = c.get('auth');
    const partials = await TemplatesService.listPartials(auth.tenantId, auth.team);
    return c.json({ success: true, partials });
  })
  .get('/:slug', async (c) => {
    const auth = c.get('auth');
    const slug = c.req.param('slug');
    const details = await TemplatesService.getTemplateBySlug(auth.tenantId, auth.team, slug);

    if (!details) {
      return c.json({ success: false, error: `Template "${slug}" not found` }, 404);
    }

    return c.json({ success: true, ...details });
  })
  .post('/:slug/versions', async (c) => {
    const parsed = await parseJsonBody(c, CreateVersionSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const version = await TemplatesService.createVersion({
        tenantId: auth.tenantId,
        team: auth.team,
        slug: c.req.param('slug'),
        request: parsed.data as unknown as CreateTemplateVersionRequest,
        author: auth.team,
      });

      return c.json({ success: true, version }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .post('/:slug/publish', async (c) => {
    const parsed = await parseJsonBody(c, PublishVersionSchema);
    if (!parsed.ok) return parsed.response;

    const auth = c.get('auth');
    try {
      const template = await TemplatesService.publishVersion(
        auth.tenantId,
        auth.team,
        c.req.param('slug'),
        parsed.data.version,
      );
      return c.json({ success: true, template });
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });
