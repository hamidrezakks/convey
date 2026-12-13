import type { Channel } from '@convey/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { type PluginsEnv, pluginAuth } from '../../auth';
import { parseJsonBody, parseQuery } from '../../validation';
import { PreferencesService } from './preferences.service';

const TopicSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string().optional(),
  isMandatory: z.boolean().default(false),
  defaultChannels: z.array(z.string()).optional(),
});

const TopicsQuerySchema = z.object({
  tenantId: z.string(),
  team: z.string(),
});

const TenantQuerySchema = z.object({
  tenantId: z.string(),
});

const UpsertPreferencesSchema = z.object({
  tenantId: z.string(),
  team: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  timezone: z.string().optional(),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
  channelPreferences: z.record(z.string(), z.boolean()).optional(),
  topicPreferences: z.record(z.string(), z.boolean()).optional(),
});

const CheckDispatchSchema = z.object({
  tenantId: z.string(),
  recipientId: z.string(),
  channel: z.string(),
  topicKey: z.string().optional(),
});

const UnsubscribeSchema = z.object({
  token: z.string(),
  topicKey: z.string().optional(),
});

export const preferencesController = new Hono<PluginsEnv>({ strict: false })
  .use('*', pluginAuth)
  // Static routes MUST precede /:recipientId
  .post('/topics', async (c) => {
    const parsed = await parseJsonBody(c, TopicSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const topic = await PreferencesService.createOrUpdateTopic({
        tenantId: parsed.data.tenantId,
        team: parsed.data.team,
        key: parsed.data.key,
        name: parsed.data.name,
        description: parsed.data.description,
        isMandatory: parsed.data.isMandatory,
        defaultChannels: parsed.data.defaultChannels as Channel[],
      });

      return c.json({ success: true, topic }, 201);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/topics', async (c) => {
    const parsed = parseQuery(c, TopicsQuerySchema);
    if (!parsed.ok) return parsed.response;

    const topics = await PreferencesService.listTopics(parsed.data.tenantId, parsed.data.team);
    return c.json({ success: true, topics });
  })
  .post('/check', async (c) => {
    const parsed = await parseJsonBody(c, CheckDispatchSchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const result = await PreferencesService.checkDispatchAllowed({
      tenantId: parsed.data.tenantId,
      recipientId: parsed.data.recipientId,
      team: (identity as { team: string }).team,
      channel: parsed.data.channel as Channel,
      topicKey: parsed.data.topicKey,
    });

    return c.json({ success: true, ...result });
  })
  .post('/unsubscribe', async (c) => {
    const parsed = await parseJsonBody(c, UnsubscribeSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const result = await PreferencesService.handleUnsubscribe(parsed.data.token, parsed.data.topicKey);
      return c.json(result);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/unsubscribe', async (c) => {
    const parsed = parseQuery(c, UnsubscribeSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const result = await PreferencesService.handleUnsubscribe(parsed.data.token, parsed.data.topicKey);
      return c.json(result);
    } catch (err: unknown) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  })
  .get('/:recipientId', async (c) => {
    const parsed = parseQuery(c, TenantQuerySchema);
    if (!parsed.ok) return parsed.response;

    const identity = c.get('pluginIdentity');
    const pref = await PreferencesService.getPreferences(
      parsed.data.tenantId,
      c.req.param('recipientId'),
      (identity as { team: string }).team,
    );
    if (!pref) {
      return c.json({ success: false, error: 'Recipient preferences not found' }, 404);
    }
    return c.json({ success: true, preferences: pref });
  })
  .put('/:recipientId', async (c) => {
    const parsed = await parseJsonBody(c, UpsertPreferencesSchema);
    if (!parsed.ok) return parsed.response;

    const updated = await PreferencesService.upsertPreferences({
      tenantId: parsed.data.tenantId,
      team: parsed.data.team,
      recipientId: c.req.param('recipientId'),
      email: parsed.data.email,
      phone: parsed.data.phone,
      timezone: parsed.data.timezone,
      quietHoursStart: parsed.data.quietHoursStart,
      quietHoursEnd: parsed.data.quietHoursEnd,
      channelPreferences: parsed.data.channelPreferences as Record<Channel, boolean>,
      topicPreferences: parsed.data.topicPreferences,
    });

    return c.json({ success: true, preferences: updated });
  });
