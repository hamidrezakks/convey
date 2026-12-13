import { beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { initializePluginTables } from '../src/db';
import { pluginsApp } from '../src/index';
import { InboxService } from '../src/modules/inbox/inbox.service';

describe('Plugins Hono HTTP Routes', () => {
  beforeAll(async () => {
    await initializePluginTables();
  });

  it('serves GET /health', async () => {
    const res = await pluginsApp.fetch(new Request('http://localhost/health'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('@convey/plugins');
  });

  it('routes GET /api/v1/plugins/preferences/unsubscribe before /:recipientId and bypasses auth', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/preferences/unsubscribe?token=invalid_token'),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.success).toBe(false);
  });

  it('rejects missing credentials on protected plugin routes with 401', async () => {
    const res = await pluginsApp.fetch(
      new Request('http://localhost/api/v1/plugins/inbox/rec_1?tenantId=ten_1&unreadOnly=false'),
    );
    expect(res.status).toBe(401);
  });

  it('parses unreadOnly=false query param as boolean false via Zod stringbool', async () => {
    const fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ tenantId: 'ten_1', team: 'growth', role: 'DEVELOPER', isSandbox: false }),
    );
    const feedSpy = spyOn(InboxService, 'getFeed').mockResolvedValueOnce({
      items: [],
      unreadCount: 0,
      totalCount: 0,
    });
    try {
      const res = await pluginsApp.fetch(
        new Request('http://localhost/api/v1/plugins/inbox/rec_1?tenantId=ten_1&unreadOnly=false', {
          headers: { authorization: 'Bearer test_key' },
        }),
      );
      expect(res.status).toBe(200);
      expect(feedSpy).toHaveBeenCalledWith({
        tenantId: 'ten_1',
        team: 'growth',
        recipientId: 'rec_1',
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
    } finally {
      fetchSpy.mockRestore();
      feedSpy.mockRestore();
    }
  });
});
