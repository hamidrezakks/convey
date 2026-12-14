'use client';

import { Activity, CheckCircle2, Lock, RotateCcw, ShieldCheck, Sliders } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '../ui/Badge';
import { CodeBlock } from '../ui/CodeBlock';

type ConsoleTab = 'waterfall' | 'dlq' | 'circuits';

interface WaterfallSpan {
  spanId: string;
  name: string;
  offsetPercent: number;
  widthPercent: number;
  durationMs: string;
  status: 'OK' | 'INFO';
  detailsJson: string;
}

const WATERFALL_SPANS: WaterfallSpan[] = [
  {
    spanId: 'spn_1',
    name: 'idempotency.reserve',
    offsetPercent: 0,
    widthPercent: 6,
    durationMs: '0.06 ms',
    status: 'OK',
    detailsJson: `{
  "spanId": "spn_1",
  "name": "idempotency.reserve",
  "store": "dragonfly-redis",
  "key": "idemp:billing:prod:inv-2026-0891",
  "ownerTokenProtected": true,
  "durationMs": 0.06
}`,
  },
  {
    spanId: 'spn_2',
    name: 'envelope.aes256_gcm',
    offsetPercent: 5,
    widthPercent: 6,
    durationMs: '0.01 ms',
    status: 'OK',
    detailsJson: `{
  "spanId": "spn_2",
  "name": "envelope.aes256_gcm",
  "cipher": "AES-256-GCM + HKDF",
  "maskedOutsideEnvelope": true,
  "durationMs": 0.01
}`,
  },
  {
    spanId: 'spn_3',
    name: 'pg.outbox_commit',
    offsetPercent: 10,
    widthPercent: 10,
    durationMs: '4.20 ms',
    status: 'OK',
    detailsJson: `{
  "spanId": "spn_3",
  "name": "pg.outbox_commit",
  "httpStatus": 202,
  "messageId": "msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2",
  "outboxShard": 7,
  "durationMs": 4.2
}`,
  },
  {
    spanId: 'spn_4',
    name: 'outbox.shard_relay',
    offsetPercent: 18,
    widthPercent: 14,
    durationMs: '8.10 ms',
    status: 'OK',
    detailsJson: `{
  "spanId": "spn_4",
  "name": "outbox.shard_relay",
  "strategy": "Murmur32v3 (16 shards) + SKIP LOCKED",
  "queue": "message-dispatch-high",
  "durationMs": 8.1
}`,
  },
  {
    spanId: 'spn_5',
    name: 'provider.resend_dispatch',
    offsetPercent: 31,
    widthPercent: 55,
    durationMs: '142.0 ms',
    status: 'OK',
    detailsJson: `{
  "spanId": "spn_5",
  "name": "provider.resend_dispatch",
  "providerId": "resend",
  "circuitState": "CLOSED",
  "opaquePublicIdExposed": "msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2",
  "durationMs": 142.0
}`,
  },
  {
    spanId: 'spn_6',
    name: 'webhook.hmac_dispatch',
    offsetPercent: 85,
    widthPercent: 15,
    durationMs: '19.4 ms',
    status: 'INFO',
    detailsJson: `{
  "spanId": "spn_6",
  "name": "webhook.hmac_dispatch",
  "event": "message.delivered",
  "signatureHeader": "X-Convey-Signature: t=...,v1=...",
  "enqueueMethod": "BullMQ.addBulk",
  "durationMs": 19.4
}`,
  },
];

export function ConsoleShowcaseSection() {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('waterfall');
  const [selectedSpanId, setSelectedSpanId] = useState<string>('spn_5');
  const [dryRunMode, setDryRunMode] = useState<boolean>(true);

  const selectedSpan = WATERFALL_SPANS.find((s) => s.spanId === selectedSpanId) ?? WATERFALL_SPANS[4];

  const dlqRequestJson = JSON.stringify(
    {
      messageIds: ['msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2'],
      dryRun: dryRunMode,
      mutations: {
        recipients: { email: 'finance@acme-corp.com' },
        metadata: { remediationReason: 'Corrected customer billing domain typo' },
      },
    },
    null,
    2,
  );

  const dlqResponseJson = dryRunMode
    ? `{
  "dryRun": true,
  "dryRunResults": [{
    "messageId": "msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2",
    "wouldReplay": true,
    "reencryptedEnvelope": false
  }]
}`
    : `{
  "dryRun": false,
  "replayedCount": 1,
  "results": [{
    "messageId": "msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2",
    "state": "queued",
    "reencryptedEnvelope": "AES-256-GCM (v2)"
  }]
}`;

  return (
    <section id="console" className="py-16 sm:py-24 bg-white scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Editorial Split Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7 space-y-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
              Included Operator Console
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
              Inspect Every Span, Replay Failures Safely, Gate Providers
            </h2>
          </div>
          <div className="lg:col-span-5 space-y-3">
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              Convey ships with a React operator console (
              <code className="font-mono text-xs bg-zinc-100 text-zinc-900 px-1.5 py-0.5 rounded border border-zinc-200">
                apps/web
              </code>
              ) backed by platform-scoped credentials kept strictly in tab memory—never exposing internal provider
              message IDs to callers.
            </p>
            <Link
              href="/docs/quickstart#start-the-operator-console"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>Run the Operator Console locally &rarr;</span>
            </Link>
          </div>
        </div>

        {/* Framed Product Mockup Window */}
        <div className="rounded-2xl border border-zinc-200 bg-white shadow-[0_20px_50px_-15px_rgba(9,9,11,0.12)] overflow-hidden">
          {/* Mock Browser Window Chrome */}
          <div className="px-4 py-3 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
              </div>
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-md bg-white border border-zinc-200 text-[11px] font-mono text-zinc-500">
                <Lock className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                <span>convey.internal/console</span>
              </div>
              <Badge variant="outline" size="sm" className="text-[10px] font-mono">
                Interactive preview
              </Badge>
            </div>

            <div role="tablist" aria-label="Console preview views" className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'waterfall', label: 'Delivery Waterfall', icon: Activity },
                  { id: 'dlq', label: 'DLQ Mutated Replay', icon: RotateCcw },
                  { id: 'circuits', label: 'Provider Circuits', icon: Sliders },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer min-h-[34px] ${
                      selected
                        ? 'bg-zinc-950 text-white font-semibold'
                        : 'bg-white text-zinc-600 hover:text-zinc-950 border border-zinc-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Delivery Waterfall Trace */}
          {activeTab === 'waterfall' && (
            <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-7 p-4 sm:p-6 space-y-4 border-b lg:border-b-0 lg:border-r border-zinc-200">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                  <div>
                    <div className="text-xs font-mono font-semibold text-zinc-950">msg_01J0N8B4Q2K9V7W3X5M1R6T8Z2</div>
                    <div className="text-[11px] text-zinc-500">
                      Billing Invoice #INV-2026-0891 · GET /v1/messages/:id/trace · Click any span
                    </div>
                  </div>
                  <Badge variant="success" size="sm" className="font-mono">
                    DELIVERED · 173.8 ms
                  </Badge>
                </div>

                <div className="space-y-2.5">
                  {WATERFALL_SPANS.map((span) => {
                    const isSelected = span.spanId === selectedSpanId;
                    return (
                      <button
                        key={span.spanId}
                        type="button"
                        onClick={() => setSelectedSpanId(span.spanId)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-300 bg-blue-50/70'
                            : 'border-zinc-100 hover:border-zinc-200 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                          <span className="font-semibold text-zinc-900">{span.name}</span>
                          <span className="text-zinc-500">{span.durationMs}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-zinc-100 relative overflow-hidden">
                          <div
                            className={`absolute top-0 bottom-0 rounded-full ${
                              span.status === 'OK' ? 'bg-blue-600' : 'bg-emerald-600'
                            }`}
                            style={{ left: `${span.offsetPercent}%`, width: `${span.widthPercent}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#0b0f17] p-4 sm:p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Span Payload Inspector</span>
                    <span className="text-emerald-400">{selectedSpan.status}</span>
                  </div>
                  <CodeBlock code={selectedSpan.detailsJson} lang="json" />
                </div>
                <div className="pt-3 border-t border-slate-800 text-[11px] font-mono text-slate-400">
                  Zero provider message ID exposure enforced across public APIs.
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: DLQ Mutated Replay Diff */}
          {activeTab === 'dlq' && (
            <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-6 p-4 sm:p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-zinc-200">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                  <div>
                    <div className="text-sm font-bold text-zinc-950 font-display">Mutated DLQ Replay</div>
                    <div className="text-xs text-zinc-500">Fix recipient typos &amp; re-encrypt without DB access</div>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 border border-zinc-200">
                    <button
                      type="button"
                      onClick={() => setDryRunMode(true)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer transition-colors ${
                        dryRunMode ? 'bg-zinc-950 text-white font-semibold' : 'text-zinc-600'
                      }`}
                    >
                      dryRun: true
                    </button>
                    <button
                      type="button"
                      onClick={() => setDryRunMode(false)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer transition-colors ${
                        !dryRunMode ? 'bg-blue-600 text-white font-semibold' : 'text-zinc-600'
                      }`}
                    >
                      dryRun: false
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 font-mono text-xs">
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                    <div className="text-[10px] uppercase tracking-wider text-rose-600 font-semibold mb-1">
                      Original Failed Envelope
                    </div>
                    <div>- recipients.email: &quot;finance@acme-corp.cmo&quot;</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold mb-1">
                      Mutated Payload (AES-256-GCM Re-Encrypted)
                    </div>
                    <div>+ recipients.email: &quot;finance@acme-corp.com&quot;</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-xl p-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>
                    {dryRunMode
                      ? 'Dry-run validates schema and eligibility without dispatching to a provider.'
                      : 'Live replay re-encrypts updated recipients & channels with AES-256-GCM before enqueueing.'}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6 bg-[#0b0f17] p-4 sm:p-6 space-y-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-slate-400">POST /v1/dlq/replay-mutated</div>
                  <CodeBlock code={dlqRequestJson} lang="json" />
                </div>
                <div className="space-y-1.5 pt-3 border-t border-slate-800">
                  <div className="text-[11px] font-mono text-emerald-400">200 OK</div>
                  <CodeBlock code={dlqResponseJson} lang="json" />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Provider Circuit Breakers */}
          {activeTab === 'circuits' && (
            <div role="tabpanel" className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                <div>
                  <div className="text-sm font-bold text-zinc-950 font-display">
                    Circuit Breakers &amp; Readiness State
                  </div>
                  <div className="text-xs text-zinc-500">
                    Stepped half-open recovery ramps with automatic failover across active transports
                  </div>
                </div>
                <Link href="/docs/providers" className="text-xs font-semibold text-blue-600 hover:underline">
                  Readiness Policy &rarr;
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-950">Resend</span>
                    <Badge variant="success" size="sm">
                      CLOSED
                    </Badge>
                  </div>
                  <div className="text-xs text-zinc-600">EMAIL · Primary</div>
                  <div className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 pt-1 border-t border-zinc-100">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Offline contract-tested</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-950">Twilio SMS</span>
                    <Badge variant="success" size="sm">
                      CLOSED
                    </Badge>
                  </div>
                  <div className="text-xs text-zinc-600">SMS · Primary + Fallback</div>
                  <div className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 pt-1 border-t border-zinc-100">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Offline contract-tested</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-950">Meta WhatsApp</span>
                    <Badge variant="warning" size="sm">
                      HALF-OPEN
                    </Badge>
                  </div>
                  <div className="text-xs text-zinc-600">WHATSAPP · 25% Ramp</div>
                  <div className="text-[11px] font-mono text-amber-800 pt-1 border-t border-amber-200/70">
                    24h session opt. enabled
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-700">Unverified Adapters</span>
                    <Badge variant="outline" size="sm">
                      GATED OFF
                    </Badge>
                  </div>
                  <div className="text-xs text-zinc-500">Disabled cohort</div>
                  <div className="text-[11px] font-mono text-zinc-500 pt-1 border-t border-zinc-200">
                    Requires provider certification
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
