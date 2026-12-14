'use client';

import { Activity, AlertTriangle, Cpu, Database, Globe, Lock, Radio, RotateCcw, Server, Zap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { Badge } from '../ui/Badge';
import { CodeBlock } from '../ui/CodeBlock';

type ScenarioId = 'otp' | 'fallback' | 'idempotency' | 'gateway';
type NodeId = 'caller' | 'gateway' | 'redis' | 'postgres' | 'bullmq' | 'whatsapp' | 'sms' | 'webhook';

interface ScenarioConfig {
  id: ScenarioId;
  label: string;
  badge: string;
  headline: string;
  summary: string;
  activeNodes: NodeId[];
  faultNodes: NodeId[];
  rerouteNodes: NodeId[];
  activeEdges: string[];
  faultEdges: string[];
  rerouteEdges: string[];
  nodeBadges: Partial<Record<NodeId, string>>;
  inspectorLang: CodeLanguage;
  inspectorTitle: string;
  inspectorCode: string;
  traceEvents: string[];
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'otp',
    label: 'OTP Happy Path',
    badge: '27.76 ms p95 burst',
    headline: 'Direct SMS acceptance in 1 Redis SET NX + 1 PostgreSQL commit',
    summary:
      'Hono validates the request with Zod v4, reserves the idempotency key in Redis, encrypts the phone handle with AES-256-GCM, writes message + outbox atomically, and dispatches via Twilio.',
    activeNodes: ['caller', 'redis', 'postgres', 'bullmq', 'sms', 'webhook'],
    faultNodes: [],
    rerouteNodes: [],
    activeEdges: ['caller-redis', 'caller-postgres', 'postgres-bullmq', 'bullmq-sms', 'sms-webhook'],
    faultEdges: [],
    rerouteEdges: [],
    nodeBadges: {
      caller: 'POST /v1/messages',
      gateway: 'Bypassed',
      redis: 'SET NX · 0.06 ms',
      postgres: 'AES-256-GCM · 1 Tx',
      bullmq: 'Priority: CRITICAL',
      whatsapp: 'Unused',
      sms: 'Twilio · 200 OK',
      webhook: 'HMAC Signed',
    },
    inspectorLang: 'sql',
    inspectorTitle: 'Transactional Ingestion & Outbox Commit',
    inspectorCode: `-- 1. Redis 1-RTT owner-token reservation:
--    SET idemp:orders:prod:otp-482 <ownerToken+hash> EX 86400 NX

-- 2. Single PostgreSQL 18 commit (encrypted envelope + masked PII):
BEGIN;
  INSERT INTO messages (public_id, team, state, metadata)
  VALUES ('msg_01J0N7C0W7...', 'orders', 'accepted', '{"_encryptedEnvelope":"...","maskedPhone":"+1***2671"}');
  INSERT INTO outbox (shard_id, type, payload, available_at)
  VALUES (7, 'message.dispatch', '{"publicId":"msg_01J0N7C0W7..."}', now());
COMMIT;`,
    traceEvents: [
      '[0.06ms] Redis SET NX acquired (team=orders, env=prod)',
      '[3.80ms] AES-256-GCM envelope sealed + PG 18 outbox committed -> HTTP 202',
      '[8.40ms] Shard #7 relay claimed row via SKIP LOCKED -> BullMQ priority queue',
      '[142ms] Twilio adapter accepted SMS -> customer webhook X-Convey-Signature sent',
    ],
  },
  {
    id: 'fallback',
    label: 'WhatsApp 503 → SMS Fallback',
    badge: 'Zero dropped alerts',
    headline: 'Declarative fallback.rules trigger SMS automatically when WhatsApp fails',
    summary:
      'WhatsApp hits repeated upstream 503 errors and exhausts bounded retries. The worker transitions WhatsApp to permanent failure and immediately enqueues the fallback SMS rule under the same msg_<ULID>.',
    activeNodes: ['caller', 'redis', 'postgres', 'bullmq'],
    faultNodes: ['whatsapp'],
    rerouteNodes: ['sms', 'webhook'],
    activeEdges: ['caller-redis', 'caller-postgres', 'postgres-bullmq'],
    faultEdges: ['bullmq-whatsapp'],
    rerouteEdges: ['whatsapp-sms', 'sms-webhook'],
    nodeBadges: {
      caller: 'fallback.rules[0]',
      gateway: 'Bypassed',
      redis: 'SET NX · Reserved',
      postgres: '1 Msg · 2 Attempts',
      bullmq: 'Trigger Fallback',
      whatsapp: '503 Exhausted',
      sms: 'Fallback Delivered',
      webhook: 'message.delivered',
    },
    inspectorLang: 'json',
    inspectorTitle: 'Declarative Fallback Contract (Executed by Worker)',
    inspectorCode: `{
  "recipients": { "whatsapp": "+14155552671", "phone": "+14155552671" },
  "channels": [{
    "channel": "whatsapp",
    "content": { "template": "order_confirmed", "language": "en", "variables": { "orderId": "482" } }
  }],
  "fallback": {
    "rules": [{
      "when": { "channel": "whatsapp", "event": "failed" },
      "send": [{ "channel": "sms", "content": { "text": "Order #482 confirmed." } }]
    }]
  }
}`,
    traceEvents: [
      '[0.07ms] Accepted primary channel=whatsapp with fallback rule on event=failed',
      '[310ms] Meta WhatsApp adapter returned 503 across bounded jitter retries -> FAILED',
      '[314ms] Worker evaluated fallback.rules -> enqueued channel=sms attempt #2',
      '[465ms] Twilio SMS delivered -> customer notified with zero caller retry code',
    ],
  },
  {
    id: 'idempotency',
    label: 'Duplicate Retry (202 Replay)',
    badge: 'Zero duplicate sends',
    headline: 'Identical retries replay the saved 202 response in 1 Redis round-trip',
    summary:
      'When an upstream client times out and retries with the same idempotencyKey and payload hash, Convey returns the original 202 response directly from Redis without creating a duplicate DB row or provider charge.',
    activeNodes: ['caller', 'redis'],
    faultNodes: [],
    rerouteNodes: [],
    activeEdges: ['caller-redis'],
    faultEdges: [],
    rerouteEdges: [],
    nodeBadges: {
      caller: 'Retry #2 (Same Key)',
      gateway: 'Bypassed',
      redis: 'HIT · Replay 202',
      postgres: 'Skipped (0 writes)',
      bullmq: 'Skipped',
      whatsapp: 'Skipped',
      sms: '0 Duplicate Cost',
      webhook: 'Unchanged',
    },
    inspectorLang: 'ts',
    inspectorTitle: 'Owner-Token Guarded Idempotency Check',
    inspectorCode: `// Same key + matching SHA-256 canonical payload hash:
//   -> Short-circuits at Redis in 1 RTT and replays saved 202 body:
//      { "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3", "state": "accepted" }

// Same key + DIFFERENT payload:
//   -> Returns HTTP 409 IDEMPOTENCY_CONFLICT

// DB rollback on error:
//   -> Lua compare-and-delete checks ownerToken so stale workers never delete another request's lock`,
    traceEvents: [
      '[0.05ms] Incoming retry carried idempotencyKey="otp-challenge-482"',
      '[0.11ms] Redis returned COMPLETED reservation with matching payload hash',
      '[0.14ms] Replayed original HTTP 202 msg_01J0N7C0W7X2R6S8V9Q9B1E4G3',
      '[0.14ms] PostgreSQL writes: 0 · Duplicate SMS charges prevented: 1',
    ],
  },
  {
    id: 'gateway',
    label: 'Go Gateway (100→1 userId)',
    badge: '14 ns route · -53% burst',
    headline: 'Omit addresses and let the stateless Go Gateway batch-resolve userId',
    summary:
      'Callers send only userId. The Go Gateway verifies caller scope against Convey, coalesces up to 100 unique users into 1 batched customer-directory lookup, enriches recipients, and forwards to Hono.',
    activeNodes: ['caller', 'gateway', 'redis', 'postgres', 'bullmq', 'sms', 'webhook'],
    faultNodes: [],
    rerouteNodes: [],
    activeEdges: [
      'caller-gateway',
      'gateway-redis',
      'gateway-postgres',
      'postgres-bullmq',
      'bullmq-sms',
      'sms-webhook',
    ],
    faultEdges: [],
    rerouteEdges: [],
    nodeBadges: {
      caller: 'userId: "alice"',
      gateway: '100 -> 1 Batch (0.69ms)',
      redis: 'SET NX · 0.06 ms',
      postgres: 'AES-256-GCM · 1 Tx',
      bullmq: 'DRR + Shards',
      whatsapp: 'Unused',
      sms: 'Enriched & Sent',
      webhook: 'HMAC Signed',
    },
    inspectorLang: 'json',
    inspectorTitle: 'Gateway Batched Customer Directory Contract',
    inspectorCode: `// Gateway -> Customer Service (POST /v1/customers/resolve, up to 100 unique userIds)
{
  "tenantId": "orders-tenant",
  "team": "orders",
  "isSandbox": false,
  "userIds": ["alice", "bob"]
}
// Enriched payload forwarded to Convey POST /v1/messages with Sonic JSON + pooled Fiber clients`,
    traceEvents: [
      '[0.02ms] Compiled route allowlist matched /v1/messages in 14 ns (0 allocs)',
      '[0.69ms] Batcher coalesced 100 user lookups into 1 HTTP POST to customer service',
      '[4.40ms] Convey accepted enriched payload into encrypted PG 18 outbox -> HTTP 202',
      '[148ms] Dispatched SMS & Email with zero recipient PII stored in caller microservice',
    ],
  },
];

const NODE_DETAILS: Record<NodeId, { title: string; subtitle: string; icon: typeof Server }> = {
  caller: { title: 'Caller / SDKs', subtitle: 'TS · Py · Go · REST', icon: Server },
  gateway: { title: 'Go Gateway', subtitle: 'Sonic + Fiber · 100→1', icon: Globe },
  redis: { title: 'Redis / Dragonfly', subtitle: 'Owner-Token SET NX', icon: Zap },
  postgres: { title: 'PostgreSQL 18', subtitle: 'AES-256-GCM + Outbox', icon: Database },
  bullmq: { title: 'BullMQ + Relay', subtitle: '16 Shards · DRR', icon: Cpu },
  whatsapp: { title: 'Meta WhatsApp', subtitle: 'Primary Transport', icon: Radio },
  sms: { title: 'Twilio SMS', subtitle: 'Fallback / Direct', icon: Activity },
  webhook: { title: 'Customer Webhook', subtitle: 'HMAC-SHA256 Signed', icon: Lock },
};

export function PipelineSimulatorSection() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('fallback');
  const [selectedNode, setSelectedNode] = useState<NodeId | null>(null);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const getNodeStyle = (id: NodeId) => {
    if (scenario.faultNodes.includes(id)) {
      return 'border-rose-300 bg-rose-50 text-rose-950 ring-2 ring-rose-500/20';
    }
    if (scenario.rerouteNodes.includes(id)) {
      return 'border-amber-300 bg-amber-50 text-amber-950 ring-2 ring-amber-500/20';
    }
    if (scenario.activeNodes.includes(id)) {
      return id === 'gateway'
        ? 'border-violet-300 bg-violet-50 text-violet-950 ring-2 ring-violet-500/15'
        : 'border-blue-300 bg-blue-50 text-zinc-950 ring-2 ring-blue-500/15';
    }
    return 'border-zinc-200 bg-zinc-50 text-zinc-400';
  };

  const getEdgeStroke = (edgeId: string) => {
    if (scenario.faultEdges.includes(edgeId)) {
      return { color: '#e11d48', dashed: false, animate: false, width: 2.5, priority: 3 };
    }
    if (scenario.rerouteEdges.includes(edgeId)) {
      return { color: '#d97706', dashed: true, animate: true, width: 2.5, priority: 2 };
    }
    if (scenario.activeEdges.includes(edgeId)) {
      return { color: '#2563eb', dashed: true, animate: true, width: 2.25, priority: 1 };
    }
    return { color: '#e4e4e7', dashed: false, animate: false, width: 1.5, priority: 0 };
  };

  const renderEdge = (id: string, d: string) => {
    const s = getEdgeStroke(id);
    return (
      <path
        key={id}
        d={d}
        fill="none"
        stroke={s.color}
        strokeWidth={s.width}
        vectorEffect="non-scaling-stroke"
        strokeDasharray={s.dashed ? '6 6' : undefined}
        strokeLinecap="round"
        className={s.animate ? 'animate-flow-dash' : undefined}
      />
    );
  };

  const desktopEdges = [
    { id: 'caller-gateway', d: 'M 160 96 C 190 96, 190 44, 220 44' },
    { id: 'caller-redis', d: 'M 160 110 C 260 110, 355 110, 430 52' },
    { id: 'caller-postgres', d: 'M 160 124 C 240 170, 330 170, 430 170' },
    { id: 'gateway-redis', d: 'M 380 44 L 430 44' },
    { id: 'gateway-postgres', d: 'M 380 60 C 405 60, 405 158, 430 158' },
    { id: 'postgres-bullmq', d: 'M 590 170 L 640 170' },
    { id: 'bullmq-whatsapp', d: 'M 790 154 C 815 154, 815 44, 840 44' },
    { id: 'bullmq-sms', d: 'M 790 170 L 840 170' },
    { id: 'whatsapp-sms', d: 'M 920 75 L 920 138' },
    { id: 'sms-webhook', d: 'M 920 201 L 920 220' },
  ].sort((a, b) => getEdgeStroke(a.id).priority - getEdgeStroke(b.id).priority);

  const renderNodeCard = (id: NodeId, className = '') => {
    const meta = NODE_DETAILS[id];
    const Icon = meta.icon;
    const isFault = scenario.faultNodes.includes(id);
    const isReroute = scenario.rerouteNodes.includes(id);
    const isSelected = selectedNode === id;
    const statusText = scenario.nodeBadges[id] ?? meta.subtitle;

    return (
      <button
        type="button"
        onClick={() => setSelectedNode(isSelected ? null : id)}
        className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${getNodeStyle(id)} ${
          isSelected ? 'ring-2 ring-zinc-950!' : ''
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold truncate">{meta.title}</span>
          </div>
          {isFault && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />}
          {isReroute && <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />}
        </div>
        <div className="text-[10px] font-mono truncate opacity-85">{statusText}</div>
      </button>
    );
  };

  return (
    <section id="architecture" className="py-16 sm:py-24 bg-[#f8f9fb] border-y border-zinc-200/90 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header + Interactive Fault/Scenario Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
              Interactive Pipeline Simulator
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
              Watch Failures Reroute and Retries Short-Circuit
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              Toggle real-world runtime conditions—from normal OTP ingestion and 100→1 Go Gateway batching to a Meta
              WhatsApp 503 outage automatically failing over to Twilio SMS.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Architecture simulation scenarios"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-zinc-200 shadow-xs"
          >
            {SCENARIOS.map((item) => {
              const selected = item.id === scenarioId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setScenarioId(item.id);
                    setSelectedNode(null);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer min-h-[36px] ${
                    selected
                      ? 'bg-zinc-950 text-white font-semibold shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Node-Edge Diagram Canvas */}
        <div
          role="tabpanel"
          className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 lg:p-8 shadow-sm space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-100">
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-zinc-950 font-display">{scenario.headline}</h3>
              <p className="text-xs sm:text-sm text-zinc-600 max-w-3xl">{scenario.summary}</p>
            </div>
            <Badge
              variant={scenario.id === 'fallback' ? 'warning' : 'primary'}
              size="md"
              className="font-mono shrink-0"
            >
              {scenario.badge}
            </Badge>
          </div>

          {/* Mobile/Tablet Responsive Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:hidden">
            {renderNodeCard('caller')}
            {renderNodeCard('gateway')}
            {renderNodeCard('redis')}
            {renderNodeCard('postgres')}
            {renderNodeCard('bullmq')}
            {renderNodeCard('whatsapp')}
            {renderNodeCard('sms')}
            {renderNodeCard('webhook')}
          </div>

          {/* Desktop Connected SVG + Node Layer */}
          <div className="space-y-4">
            <div className="relative hidden lg:block h-[220px]">
              <svg
                viewBox="0 0 1000 220"
                preserveAspectRatio="none"
                className="w-full h-full pointer-events-none"
                role="img"
                aria-label={`Pipeline flow diagram for ${scenario.label}`}
              >
                {desktopEdges.map((edge) => renderEdge(edge.id, edge.d))}
              </svg>

              <div className="absolute inset-0 pointer-events-none z-10">
                <div className="relative w-full h-full">
                  <div className="pointer-events-auto absolute left-0 top-[78px] w-[16%]">
                    {renderNodeCard('caller')}
                  </div>
                  <div className="pointer-events-auto absolute left-[22%] top-[12px] w-[16%]">
                    {renderNodeCard('gateway')}
                  </div>
                  <div className="pointer-events-auto absolute left-[43%] top-[12px] w-[16%]">
                    {renderNodeCard('redis')}
                  </div>
                  <div className="pointer-events-auto absolute left-[43%] top-[138px] w-[16%]">
                    {renderNodeCard('postgres')}
                  </div>
                  <div className="pointer-events-auto absolute left-[64%] top-[138px] w-[15%]">
                    {renderNodeCard('bullmq')}
                  </div>
                  <div className="pointer-events-auto absolute left-[84%] top-[12px] w-[16%]">
                    {renderNodeCard('whatsapp')}
                  </div>
                  <div className="pointer-events-auto absolute left-[84%] top-[138px] w-[16%]">
                    {renderNodeCard('sms')}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Webhook Summary Strip on Desktop */}
            <div className="hidden lg:flex items-center justify-between gap-4 pt-4 border-t border-zinc-100">
              <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-blue-600 inline-block" /> Active Path
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-rose-600 inline-block" /> Provider Fault (503)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-amber-600 inline-block" /> Automatic Fallback
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono text-zinc-500">Receipt:</span>
                {renderNodeCard('webhook', 'py-1.5 px-3 min-w-[200px]')}
              </div>
            </div>
          </div>

          {/* Dark Obsidian Execution Inspector */}
          <div className="obsidian-window rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-slate-800 space-y-3 bg-[#0f1522]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-sky-400 font-semibold">
                  Execution Trace Log
                </span>
                <Link href="/docs/architecture" className="text-[11px] font-mono text-slate-400 hover:text-white">
                  Architecture Docs &rarr;
                </Link>
              </div>
              <ul className="space-y-2 text-[11px] font-mono text-slate-300">
                {scenario.traceEvents.map((line) => (
                  <li key={line} className="leading-relaxed border-l-2 border-slate-700 pl-2.5">
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-7 p-4 sm:p-5 bg-[#0b0f17] overflow-x-auto touch-scroll space-y-2">
              <div className="text-[11px] font-mono text-slate-400">{scenario.inspectorTitle}</div>
              <CodeBlock code={scenario.inspectorCode} lang={scenario.inspectorLang} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
