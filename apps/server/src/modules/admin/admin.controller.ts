import { Channel, type MessageStatus, type SuppressionReason } from '@convey/shared';
import { Hono } from 'hono';
import { env } from '../../config/env';
import type { AppEnv } from '../../http/env';
import { sanitizeServerErrorMessage } from '../../http/security';
import { readOptionalJson } from '../../http/validation';
import { AdminDocs, withOpenApi } from '../../openapi';
import { requireAuth } from '../auth/auth.middleware';
import { jsonResponse } from '../messaging/messaging.controller';
import { BudgetError, BudgetService } from '../policies/budget.service';
import { CarrierCostMatrix } from '../policies/carrier-cost-matrix';
import { fxEngine } from '../policies/fx-engine';
import { clearPolicyCache } from '../policies/policy-engine';
import { QuotaManager } from '../policies/quota-manager';
import type { ProviderProxyConfig } from '../providers/core/transport';
import { ReportingService } from '../reports/reporting.service';
import { ReportingDoctorService } from '../reports/reporting-doctor.service';
import { adminService } from './admin.service';

function resolveSandboxFlag(
  query: Record<string, string | undefined>,
  headers: Record<string, string | undefined>,
): boolean | undefined {
  if (
    query.isSandbox === 'true' ||
    headers['x-convey-sandbox'] === 'true' ||
    headers['x-convey-environment'] === 'sandbox'
  ) {
    return true;
  }
  if (query.isSandbox === 'false' || headers['x-convey-environment'] === 'production') {
    return false;
  }
  return undefined;
}

export const adminController = new Hono<AppEnv>({ strict: false })
  .use('*', requireAuth('platform'))

  .get(
    '/overview',
    withOpenApi(AdminDocs.overview, async (c) => {
      const overview = await adminService.getOverview(resolveSandboxFlag(c.req.query(), c.req.header()));
      return jsonResponse(overview, 200);
    }),
  )

  .get(
    '/telemetry/live',
    withOpenApi(AdminDocs.telemetryLive, async (c) => {
      const snapshot = await adminService.getLiveTelemetrySnapshot(resolveSandboxFlag(c.req.query(), c.req.header()));
      return jsonResponse(snapshot, 200);
    }),
  )

  .get(
    '/messages',
    withOpenApi(AdminDocs.messagesExplorer, async (c) => {
      const q = c.req.query();
      const result = await adminService.listMessages({
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 20,
        teamId: q.teamId,
        channel: q.channel as Channel | undefined,
        status: q.status as MessageStatus | undefined,
        search: q.search,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
        startDate: q.startDate,
        endDate: q.endDate,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get(
    '/messages/:id',
    withOpenApi(AdminDocs.messageDetails, async (c) => {
      try {
        const details = await adminService.getMessageDetails(c.req.param('id') ?? '');
        if (!details) {
          return jsonResponse({ error: 'Message not found' }, 404);
        }
        return jsonResponse(details, 200);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unknown error';
        return jsonResponse({ error: sanitizeServerErrorMessage(errMsg, env.NODE_ENV) }, 500, c.get('traceHeader'));
      }
    }),
  )

  .get(
    '/audit-logs',
    withOpenApi(AdminDocs.auditLogs, async (c) => {
      const q = c.req.query();
      const result = await adminService.listAuditLogs({
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 50,
        tenantId: q.tenantId,
        team: q.team,
        action: q.action,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get(
    '/providers',
    withOpenApi(AdminDocs.providersList, async () => {
      const providers = await adminService.listProviders();
      return jsonResponse(providers, 200);
    }),
  )

  // Static /providers/* routes MUST precede /providers/:providerId/*
  .get(
    '/providers/catalog',
    withOpenApi(AdminDocs.providersCatalog, () => {
      return jsonResponse(adminService.getProviderCatalog(), 200);
    }),
  )

  .get(
    '/providers/configured',
    withOpenApi(AdminDocs.providersConfigured, async () => {
      const configured = await adminService.getConfiguredProviders();
      return jsonResponse(configured, 200);
    }),
  )

  .post(
    '/providers/register',
    withOpenApi(AdminDocs.providersRegister, async (c) => {
      const b = await readOptionalJson<{
        providerId?: string;
        channel?: Channel;
        credentials?: Record<string, string>;
        baseCurrency?: string;
        unitCost?: number;
        config?: Record<string, unknown>;
        isPrimary?: boolean;
        priority?: number;
        weight?: number;
        fallbackProviderId?: string;
      }>(c);
      const res = await adminService.registerProvider({
        providerId: b.providerId || '',
        channel: b.channel || ('EMAIL' as Channel),
        credentials: b.credentials || {},
        baseCurrency: b.baseCurrency,
        unitCost: b.unitCost,
        config: b.config,
        isPrimary: b.isPrimary,
        priority: b.priority,
        weight: b.weight,
        fallbackProviderId: b.fallbackProviderId,
      });
      return jsonResponse(res, 200);
    }),
  )

  .delete(
    '/providers/configured/:id',
    withOpenApi(AdminDocs.providersDeleteConfigured, async (c) => {
      const res = await adminService.deleteConfiguredProvider(c.req.param('id') ?? '');
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/providers/test-connection',
    withOpenApi(AdminDocs.providersTestConnection, async (c) => {
      const b = await readOptionalJson<{
        providerId?: string;
        credentials?: Record<string, string>;
        config?: Record<string, unknown>;
      }>(c);
      const res = await adminService.testProviderConnection(b.providerId || '', b.credentials || {}, b.config);
      return jsonResponse(res, 200);
    }),
  )

  .post('/providers/test-proxy', async (c) => {
    const b = await readOptionalJson<{ proxy?: ProviderProxyConfig }>(c);
    if (!b.proxy) {
      return jsonResponse({ success: false, error: 'No proxy configuration provided' }, 400);
    }
    const res = await adminService.testProxyConnection(b.proxy);
    return jsonResponse(res, 200);
  })

  .post(
    '/providers/seed-all',
    withOpenApi(AdminDocs.providersSeedAll, async () => {
      if (env.NODE_ENV === 'production') {
        return jsonResponse(
          { error: { code: 'FORBIDDEN', message: 'Provider seeding is disabled in production' } },
          403,
        );
      }
      const res = await adminService.seedAllProviders();
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/providers/env-export',
    withOpenApi(AdminDocs.providersEnvExport, () => {
      return jsonResponse(adminService.exportEnvVariables(), 200);
    }),
  )

  .post(
    '/providers/:providerId/circuit',
    withOpenApi(AdminDocs.circuitOverride, async (c) => {
      const b = await readOptionalJson<{
        action?: 'CLOSE' | 'FORCE_OPEN' | 'FORCE_HALF_OPEN';
        rampPercentage?: number;
      }>(c);
      const action = b.action || 'FORCE_HALF_OPEN';
      const rampPercentage = b.rampPercentage || 20;
      const res = await adminService.setProviderCircuitState(c.req.param('providerId') ?? '', action, rampPercentage);
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/providers/:providerId/canary',
    withOpenApi(AdminDocs.canaryProbe, async (c) => {
      const res = await adminService.triggerCanaryProbe(c.req.param('providerId') ?? '');
      return jsonResponse(res, 200);
    }),
  )

  .post(
    '/dlq/replay',
    withOpenApi(AdminDocs.dlqReplay, async (c) => {
      const b = await readOptionalJson<{ dryRun?: boolean }>(c);
      const res = await adminService.replayDlq(b);
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/suppressions',
    withOpenApi(AdminDocs.suppressionsList, async (c) => {
      const list = await adminService.listSuppressions(c.req.query('search'));
      return jsonResponse(list, 200);
    }),
  )

  .post(
    '/suppressions',
    withOpenApi(AdminDocs.suppressionsAdd, async (c) => {
      const b = await readOptionalJson<{
        teamId?: string;
        recipient?: string;
        channel?: string;
        reason?: string;
      }>(c);
      const res = await adminService.addSuppression({
        teamId: b.teamId || 'default_team',
        recipient: b.recipient || '',
        channel: (b.channel || 'EMAIL') as Channel,
        reason: (b.reason || 'MANUAL_BLOCK') as SuppressionReason,
      });
      return jsonResponse(res, 200);
    }),
  )

  .delete(
    '/suppressions/:id',
    withOpenApi(AdminDocs.suppressionsDelete, async (c) => {
      const res = await adminService.removeSuppression(c.req.param('id') ?? '');
      return jsonResponse(res, 200);
    }),
  )

  .get(
    '/policies',
    withOpenApi(AdminDocs.policiesList, async () => {
      const policies = await adminService.listPolicies();
      return jsonResponse(policies, 200);
    }),
  )

  .get('/budgets/:team/holds', async (c) => {
    return jsonResponse(await BudgetService.listHolds(c.req.param('team')), 200);
  })

  .post('/budgets/:team/holds/:id/reconcile', async (c) => {
    const input = await readOptionalJson<{ outcome?: string; reason?: string }>(c);
    if (!input || !['committed', 'released'].includes(input.outcome || '') || typeof input.reason !== 'string') {
      return jsonResponse({ error: 'Outcome and evidence note are required' }, 400);
    }
    const auth = c.get('auth');
    try {
      await BudgetService.settle(c.req.param('id'), input.outcome as 'committed' | 'released', {
        team: c.req.param('team'),
        actorId: auth.apiKeyId || 'development',
        reason: input.reason,
      });
      return jsonResponse({ success: true }, 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 409);
      throw error;
    }
  })

  .get('/budgets/:team', async (c) => {
    try {
      return jsonResponse(await BudgetService.get(c.req.param('team')), 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 409);
      throw error;
    }
  })

  .put('/budgets/:team', async (c) => {
    const input = await readOptionalJson<{ monthlyBudget?: unknown; currency?: unknown; hardStop?: unknown }>(c);
    if (
      !input ||
      typeof input.monthlyBudget !== 'number' ||
      typeof input.currency !== 'string' ||
      typeof input.hardStop !== 'boolean'
    ) {
      return jsonResponse({ error: 'monthlyBudget, currency and hardStop are required' }, 400);
    }
    const team = c.req.param('team');
    try {
      await BudgetService.save(team, {
        monthlyBudget: input.monthlyBudget,
        currency: input.currency,
        hardStop: input.hardStop,
      });
      clearPolicyCache(team);
      return jsonResponse(await BudgetService.get(team), 200);
    } catch (error) {
      if (error instanceof BudgetError) return jsonResponse({ error: error.message }, 400);
      throw error;
    }
  })

  .post(
    '/composer/send-test',
    withOpenApi(AdminDocs.composerSendTest, async (c) => {
      const headers = c.req.header();
      const b = await readOptionalJson<{
        channel?: Channel;
        recipient?: string;
        payload?: Record<string, unknown>;
        teamId?: string;
        isSandbox?: boolean;
      }>(c);
      const isSandbox =
        typeof b.isSandbox === 'boolean'
          ? b.isSandbox
          : headers['x-convey-sandbox'] === 'true' || headers['x-convey-environment'] === 'sandbox';

      const res = await adminService.sendTestMessage({
        channel: b.channel || ('EMAIL' as Channel),
        recipient: b.recipient || '',
        payload: b.payload || {},
        teamId: b.teamId,
        isSandbox,
      });
      return jsonResponse(res, 200);
    }),
  )

  .get('/currencies', () => {
    const rates = fxEngine.getAllRates();
    return jsonResponse({ base: 'USD', timestamp: new Date().toISOString(), currencies: rates }, 200);
  })

  .get(
    '/reports/overview',
    withOpenApi(AdminDocs.reportsOverview, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getReportingOverview({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/teams',
    withOpenApi(AdminDocs.reportsTeams, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getTeamReports({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/categories',
    withOpenApi(AdminDocs.reportsCategories, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getCategoryReports({
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/campaigns',
    withOpenApi(AdminDocs.reportsCampaigns, async (c) => {
      const q = c.req.query();
      const report = await ReportingService.getCampaignReports({
        search: q.search,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        startDate: q.startDate,
        endDate: q.endDate,
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 20,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });
      return jsonResponse(report, 200);
    }),
  )

  .get(
    '/reports/campaigns/:campaignId',
    withOpenApi(AdminDocs.reportsCampaignDetails, async (c) => {
      const details = await ReportingService.getCampaignDetails(c.req.param('campaignId') ?? '', {
        isSandbox: resolveSandboxFlag(c.req.query(), c.req.header()),
      });
      if (!details) {
        return jsonResponse({ error: 'Campaign not found' }, 404);
      }
      return jsonResponse(details, 200);
    }),
  )

  .get(
    '/reports/export',
    withOpenApi(AdminDocs.reportsExport, async (c) => {
      const q = c.req.query();
      const type = (q.type || 'campaigns') as 'teams' | 'categories' | 'campaigns' | 'overview';
      const format = (q.format || 'csv') as 'csv' | 'json';

      const exported = await ReportingService.exportReport(type, format, {
        startDate: q.startDate,
        endDate: q.endDate,
        teamId: q.teamId,
        category: q.category,
        campaignId: q.campaignId,
        isSandbox: resolveSandboxFlag(q, c.req.header()),
      });

      const filename = `convey_report_${type}_${new Date().toISOString().slice(0, 10)}.${format}`;
      return new Response(exported.content, {
        status: 200,
        headers: {
          'Content-Type': exported.contentType,
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }),
  )

  .post(
    '/reports/reconcile',
    withOpenApi(AdminDocs.reportsReconcile, async (c) => {
      const b = await readOptionalJson<{
        startDate?: string;
        endDate?: string;
        teamId?: string;
        category?: string;
        campaignId?: string;
      }>(c);
      const result = await ReportingDoctorService.reconcile({
        startDate: b.startDate ? new Date(b.startDate) : undefined,
        endDate: b.endDate ? new Date(b.endDate) : undefined,
        teamId: b.teamId,
        category: b.category,
        campaignId: b.campaignId,
      });
      return jsonResponse(result, 200);
    }),
  )

  .post(
    '/reports/doctor',
    withOpenApi(AdminDocs.reportsReconcile, async (c) => {
      const b = await readOptionalJson<{
        startDate?: string;
        endDate?: string;
        teamId?: string;
        category?: string;
        campaignId?: string;
      }>(c);
      const result = await ReportingDoctorService.reconcile({
        startDate: b.startDate ? new Date(b.startDate) : undefined,
        endDate: b.endDate ? new Date(b.endDate) : undefined,
        teamId: b.teamId,
        category: b.category,
        campaignId: b.campaignId,
      });
      return jsonResponse(result, 200);
    }),
  )

  .get('/carrier-rates', (c) => {
    const rateCards = CarrierCostMatrix.getRateCards();
    const recipient = c.req.query('recipient');
    const channel = (c.req.query('channel') as Channel) || Channel.SMS;

    let evaluation = null;
    if (recipient) {
      evaluation = CarrierCostMatrix.evaluateLeastCostRouting(channel, recipient);
    }

    return jsonResponse({ rateCards, evaluation }, 200);
  })

  .get('/quota', async (c) => {
    const tenantId = c.req.query('tenantId') || '019ff136-0000-7000-8000-000000000001';
    const plan = (c.req.query('plan') || 'pro') as 'community' | 'pro' | 'enterprise';
    const status = await QuotaManager.getQuotaStatus(tenantId, plan);
    return jsonResponse(status, 200);
  })

  .post(
    '/api-keys/:id/revoke',
    withOpenApi(AdminDocs.revokeApiKey, async (c) => {
      const auth = c.get('auth');
      const apiKeyId = c.req.param('id') ?? '';
      const result = await adminService.revokeApiKey(apiKeyId, {
        tenantId: auth.tenantId || 'default-tenant',
        team: auth.team || 'default-team',
        actorId: auth.apiKeyId || 'development',
        actorRole: auth.role || 'ORG_ADMIN',
      });
      if (!result) {
        return jsonResponse({ error: 'API key not found' }, 404);
      }
      return jsonResponse(result, 200);
    }),
  )

  .get('/stream', async (c) => {
    const isSandbox = c.req.query('isSandbox') === 'true';
    const initialMessages = await adminService.listMessages({ limit: 15, isSandbox });
    let interval: ReturnType<typeof setInterval> | undefined;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`),
        );

        for (const msg of initialMessages.messages) {
          controller.enqueue(encoder.encode(`event: message\ndata: ${JSON.stringify(msg)}\n\n`));
        }

        interval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));
          } catch {
            if (interval) clearInterval(interval);
          }
        }, 5000);
      },
      cancel() {
        if (interval) clearInterval(interval);
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  });
