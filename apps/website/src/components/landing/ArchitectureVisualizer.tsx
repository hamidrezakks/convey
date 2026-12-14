'use client';

import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Layers,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Server,
  Zap,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { Badge } from '../ui/Badge';
import { CodeBlock } from '../ui/CodeBlock';

interface StageInfo {
  id: number;
  name: string;
  shortName: string;
  icon: React.ElementType;
  badge: string;
  techTag: string;
  description: string;
  lang: CodeLanguage;
  codeSnippet: string;
  metrics: { label: string; value: string }[];
}

const stages: StageInfo[] = [
  {
    id: 1,
    name: '1. Hono + Zod v4 Ingestion (or Go Gateway)',
    shortName: 'API Ingestion',
    icon: Server,
    badge: 'Hono + Zod v4',
    techTag: 'Validated Wire Schema',
    description:
      'Hono verifies the stored API key scope and validates the payload with Zod v4. Optionally route through the Go Recipient Gateway to batch-resolve missing addresses by userId before forwarding.',
    lang: 'json',
    codeSnippet: `{
  "idempotencyKey": "order-482",
  "userId": "alice",
  "team": "orders",
  "category": "transactional",
  "country": "US",
  "channels": [{ "channel": "sms", "content": { "text": "Confirmed." } }]
}`,
    metrics: [
      { label: 'HTTP Stack', value: 'Bun 1.4.5 + Hono' },
      { label: 'Gateway Option', value: '100 -> 1 userId lookup' },
    ],
  },
  {
    id: 2,
    name: '2. Owner-Token Idempotency Reservation',
    shortName: 'Idempotency',
    icon: Zap,
    badge: 'Owner-Token SET NX',
    techTag: '24h Default TTL',
    description:
      'A 1-RTT Redis/Dragonfly SET NX reserves the team- and sandbox-scoped key with a canonical payload hash. Rollback compares an owner token via Lua so stale handlers never clear another request.',
    lang: 'ts',
    codeSnippet: `// 1-RTT atomic reservation (scoped by team + sandbox)
// SET idemp:<team>:<env>:<key> <ownerToken+hash> EX 86400 NX

// Duplicate completed request -> replays saved 202 response
// Conflicting or in-flight key -> 409 IDEMPOTENCY_CONFLICT
// Rollback on DB failure -> Lua owner-token compare-and-delete`,
    metrics: [
      { label: 'Identical Replay', value: 'Saved 202 body' },
      { label: 'Mismatch / In-Flight', value: '409 Conflict' },
    ],
  },
  {
    id: 3,
    name: '3. Encrypted Message & Outbox Commit',
    shortName: 'PG 18 Commit',
    icon: Database,
    badge: 'AES-256-GCM',
    techTag: '1 PG Transaction',
    description:
      'Recipients and payloads are encrypted with AES-256-GCM + HKDF inside _encryptedEnvelope, while only masked PII and stripped channel metadata sit outside. One PostgreSQL 18 commit writes message + outbox and returns 202.',
    lang: 'sql',
    codeSnippet: `BEGIN;
  INSERT INTO messages (public_id, team, state, metadata)
  VALUES ('msg_01J0N7...', 'orders', 'accepted', '{"_encryptedEnvelope":"..."}');
  INSERT INTO outbox (shard_id, type, payload, available_at)
  VALUES (shard, 'message.dispatch', '{"maskedRecipient":"+1***2671"}', now());
COMMIT;`,
    metrics: [
      { label: 'DB Round Trips', value: '1 Transaction' },
      { label: 'At-Rest PII', value: 'Masked + Encrypted' },
    ],
  },
  {
    id: 4,
    name: '4. Sharded Outbox Relay & Bulk Webhooks',
    shortName: 'Outbox Relay',
    icon: Cpu,
    badge: '16 Shards · addBulk',
    techTag: 'SKIP LOCKED',
    description:
      'Murmur32v3 hashes tenantId:messageId across 16 virtual shards. Relay workers claim ready rows with FOR UPDATE SKIP LOCKED and batch-enqueue message and webhook jobs via BullMQ addBulk.',
    lang: 'ts',
    codeSnippet: `// Deterministic virtual shard assignment (Bun SIMD)
const shard = (Bun.hash.murmur32v3(\`\${tenantId}:\${messageId}\`) >>> 0) % 16;

// Claim pending shard batch & dispatch via queue.addBulk(...)
// SELECT * FROM outbox WHERE shard_id = $1 AND state = 'pending'
//   AND available_at <= now() ORDER BY available_at ASC LIMIT 250 FOR UPDATE SKIP LOCKED`,
    metrics: [
      { label: 'Virtual Shards', value: '16 (Murmur32v3)' },
      { label: 'Webhook Enqueue', value: 'Parallel addBulk' },
    ],
  },
  {
    id: 5,
    name: '5. BullMQ Workers, Role Split & DRR',
    shortName: 'Queue Workers',
    icon: Activity,
    badge: 'CONVEY_ROLE',
    techTag: '<=30m Horizon + DRR',
    description:
      'Scale HTTP APIs and workers independently via CONVEY_ROLE (api / worker / all) with PostgreSQL advisory locks on maintenance tasks. Due work <=30m enters BullMQ priority & DRR queues; longer schedules stay in PG until promoted.',
    lang: 'ts',
    codeSnippet: `// Horizontal split: CONVEY_ROLE=api | worker | all
// Scheduling horizon (1800s default):
//   due <= 30m -> BullMQ priority + DRR tenant fairness queues
//   due >  30m -> PostgreSQL scheduled_at -> advisory-locked promoter

// Failed sends enter DLQ; POST /v1/dlq/replay-mutated
// re-encrypts updated recipients & channels with AES-256-GCM.`,
    metrics: [
      { label: 'Queue Horizon', value: '30 min (configurable)' },
      { label: 'Role Scaling', value: 'api / worker / all' },
    ],
  },
  {
    id: 6,
    name: '6. Provider Dispatch, Fallbacks & Receipts',
    shortName: 'Provider Dispatch',
    icon: Radio,
    badge: 'Fail-Closed Ingress',
    techTag: 'Circuits + Receipts',
    description:
      'Readiness-gated adapters dispatch with bounded full-jitter retries, stepped half-open circuit recovery, and opt-in 24h WhatsApp session conversion. Inbound callbacks fail closed and emit HMAC-signed customer webhooks.',
    lang: 'ts',
    codeSnippet: `// Message lifecycle
// accepted -> queued -> sending -> sent | delivered | failed

// Inbound vendor webhooks (fail-closed): POST /v1/webhooks/:provider
// Outbound customer events (HMAC-SHA256): X-Convey-Signature: t=...,v1=...`,
    metrics: [
      { label: 'Failure Handling', value: 'Fallback + Circuit' },
      { label: 'Webhook Security', value: 'Fail-Closed + HMAC' },
    ],
  },
];

export function ArchitectureVisualizer() {
  const [activeStage, setActiveStage] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setActiveStage((prev) => (prev < 6 ? prev + 1 : 1));
    }, 4000);
    return () => clearInterval(interval);
  }, [isPlaying]);

  const current = stages.find((s) => s.id === activeStage) || stages[0];
  const progressPercent = Math.round(((activeStage - 1) / (stages.length - 1)) * 100);

  return (
    <section
      id="architecture"
      className="py-16 sm:py-20 bg-[#080c14] border-t border-b border-slate-800/80 scroll-mt-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Section Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pipeline Architecture</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            From Durable 202 Acceptance to Delivery Outcomes
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Step through every stage of the ingestion fast path, encrypted outbox relay, and horizontally scalable
            worker pipeline.
          </p>
        </div>

        {/* Connected Pipeline Progress Track (Desktop) */}
        <div className="hidden lg:block px-10">
          <div className="relative h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(progressPercent, 8)}%` }}
            />
          </div>
        </div>

        {/* Pipeline Stage Selector */}
        <div
          role="tablist"
          aria-label="Pipeline stages"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3"
        >
          {stages.map((stage) => {
            const isActive = stage.id === activeStage;
            const isCompleted = stage.id < activeStage;
            const Icon = stage.icon;

            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveStage(stage.id);
                  setIsPlaying(false);
                }}
                className={`flex flex-col items-start p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden min-h-[88px] justify-between ${
                  isActive
                    ? 'bg-sky-500/10 border-sky-500/50 shadow-[0_0_20px_rgba(56,189,248,0.18)]'
                    : isCompleted
                      ? 'bg-slate-900/60 border-slate-700/60 text-slate-300'
                      : 'bg-slate-950/40 border-slate-800/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center ${
                      isActive
                        ? 'bg-sky-500 text-slate-950 font-bold'
                        : isCompleted
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                    ) : (
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">0{stage.id}</span>
                </div>

                <div className="w-full">
                  <div className="text-xs font-semibold text-slate-100 truncate">{stage.shortName}</div>
                  <div className="text-[10px] text-sky-400/90 font-mono truncate">{stage.badge}</div>
                </div>

                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-sky-400 to-cyan-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Stage Card */}
        <div
          role="tabpanel"
          className="rounded-2xl border border-slate-800 bg-[#0a0f1c] p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 shadow-2xl glass-panel"
        >
          {/* Left Description & Metrics */}
          <div className="lg:col-span-6 space-y-4 sm:space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary" size="sm">
                  Stage {current.id} of 6
                </Badge>
                <Badge variant="outline" size="sm" className="font-mono text-[11px]">
                  {current.techTag}
                </Badge>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-white font-display leading-snug">{current.name}</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{current.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {current.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-2.5 sm:p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-0.5"
                >
                  <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono">{m.label}</div>
                  <div className="text-xs sm:text-sm font-bold text-sky-400 font-mono">{m.value}</div>
                </div>
              ))}
            </div>

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-3 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700/80 transition-colors cursor-pointer min-h-[38px]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Auto Play</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStage((prev) => (prev > 1 ? prev - 1 : 6));
                    setIsPlaying(false);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition-colors cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
                  aria-label="Previous stage"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveStage((prev) => (prev < 6 ? prev + 1 : 1));
                    setIsPlaying(false);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition-colors cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
                  aria-label="Next stage"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveStage(1);
                  setIsPlaying(false);
                }}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 border border-slate-700/80 transition-colors ml-auto cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
                aria-label="Reset to stage 1"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Code Block */}
          <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#070b12] overflow-hidden flex flex-col shadow-inner">
            <div className="flex items-center justify-between px-3 sm:px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs font-mono text-slate-400">
              <span className="text-slate-300 font-medium text-xs">{current.badge}</span>
              <span className="text-[11px] text-slate-400">Schematic view</span>
            </div>
            <div className="p-3.5 sm:p-4 overflow-x-auto touch-scroll flex-1">
              <CodeBlock code={current.codeSnippet} lang={current.lang} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
