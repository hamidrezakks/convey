'use client';

import { BellRing, Check, Cpu, Lock, Minus, Server, TrendingUp, X } from 'lucide-react';
import { useId, useState } from 'react';
import { formatCurrency, formatNumber } from '../../lib/utils';
import { Badge } from '../ui/Badge';

interface ComparisonRow {
  capability: string;
  diy: { label: string; tone: 'bad' | 'warn' };
  saas: { label: string; tone: 'bad' | 'warn' };
  convey: string;
}

const comparisonRows: ComparisonRow[] = [
  {
    capability: 'Infrastructure Footprint',
    diy: { label: 'Ad-hoc workers + extra brokers & cron jobs', tone: 'warn' },
    saas: { label: 'Vendor-hosted black box; zero infra control', tone: 'bad' },
    convey: 'Only PostgreSQL 18 + Redis/DragonflyDB — no Kafka, ZooKeeper, or MongoDB',
  },
  {
    capability: 'Ingestion & Idempotency',
    diy: { label: 'Ad-hoc DB inserts & race-prone retries', tone: 'bad' },
    saas: { label: 'Vendor black-box queue', tone: 'warn' },
    convey: '1-RTT Redis SET NX (owner-token) + 1 PG 18 outbox tx (HTTP 202)',
  },
  {
    capability: 'PII & Credential Control',
    diy: { label: 'Plaintext columns & scattered .env keys', tone: 'bad' },
    saas: { label: 'Customer handles & payloads leave your VPC', tone: 'bad' },
    convey: 'AES-256-GCM + HKDF envelopes, masked PII metadata, key rotation',
  },
  {
    capability: 'Per-Message Economics',
    diy: { label: 'Direct vendor fees + ongoing glue upkeep', tone: 'warn' },
    saas: { label: 'Per-notification SaaS markup on every send', tone: 'bad' },
    convey: 'Direct vendor pricing + opt-in 24h WhatsApp session conversion',
  },
  {
    capability: 'Failover & Recovery',
    diy: { label: 'Hand-rolled scripts & manual DB edits', tone: 'bad' },
    saas: { label: 'Basic retries; limited payload mutation', tone: 'warn' },
    convey: 'Declarative fallback.rules & cascade, circuit breakers, DLQ dry-run replay',
  },
  {
    capability: 'Recipient Resolution',
    diy: { label: 'Repeated user-table joins across services', tone: 'warn' },
    saas: { label: 'Mandatory contact sync to vendor cloud', tone: 'bad' },
    convey: 'Optional stateless Go Gateway (userId lookup in batched 100→1 calls)',
  },
  {
    capability: 'Scaling & Multi-Tenant Ops',
    diy: { label: 'Monolith workers sharing one queue', tone: 'bad' },
    saas: { label: 'Shared multi-tenant noisy neighbors', tone: 'warn' },
    convey: 'CONVEY_ROLE api/worker split, 16-shard outbox, DRR fairness, Prometheus',
  },
];

const capabilityTiles = [
  {
    icon: Server,
    title: 'Zero-Bloat Stack & CONVEY_ROLE Split',
    body: 'Start in one process on PostgreSQL 18 + Redis/DragonflyDB—no Kafka or MongoDB—then split API ingestion from workers via CONVEY_ROLE.',
  },
  {
    icon: Lock,
    title: 'AES-256-GCM + Masked PII',
    body: 'Encrypt handles and payloads inside _encryptedEnvelope; store only masked identifiers outside.',
  },
  {
    icon: Cpu,
    title: '16-Shard Relay & DRR Fairness',
    body: 'Murmur32v3 SKIP LOCKED relay + Deficit Round Robin queues prevent noisy tenants from starving OTPs.',
  },
  {
    icon: BellRing,
    title: 'Console & RFC 8058 Plugins',
    body: 'Includes Operator Console, SSE in-app inbox feed, quiet hours, and one-click email unsubscribe.',
  },
];

export function ComparisonSection() {
  const uid = useId();
  const [monthlyVolume, setMonthlyVolume] = useState<number>(250000);
  const [engagementRate, setEngagementRate] = useState<number>(45);
  const [templateFee, setTemplateFee] = useState<number>(0.055);

  const traditionalCost = monthlyVolume * templateFee;
  const freeSessionMessages = monthlyVolume * (engagementRate / 100);
  const conveyCost = (monthlyVolume - freeSessionMessages) * templateFee;
  const monthlySavings = traditionalCost - conveyCost;
  const annualSavings = monthlySavings * 12;
  const savingsPercent = Math.round((monthlySavings / traditionalCost) * 100);

  return (
    <section id="why-convey" className="py-16 sm:py-24 bg-white scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Header */}
        <div className="space-y-3 max-w-3xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
            Why Teams Switch to Convey
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
            Replace Brittle Glue and Per-Send SaaS Taxes
          </h2>
          <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
            Get the ergonomics of a unified messaging API while retaining PostgreSQL outbox durability, VPC PII custody,
            and direct provider pricing.
          </p>
        </div>

        {/* Crisp Light Editorial Comparison Table */}
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
          <section
            aria-label="Comparison between DIY provider glue, Managed notification SaaS, and Convey"
            className="overflow-x-auto touch-scroll"
          >
            <table className="w-full text-left text-xs border-collapse min-w-[720px]">
              <caption className="sr-only">
                Architectural and operational comparison of DIY provider glue, Managed Notification SaaS, and Convey
              </caption>
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80">
                  <th scope="col" className="py-3.5 px-5 font-mono text-zinc-500 font-semibold w-[20%]">
                    Capability
                  </th>
                  <th scope="col" className="py-3.5 px-5 font-semibold text-zinc-700 w-[25%]">
                    DIY Provider Glue
                  </th>
                  <th scope="col" className="py-3.5 px-5 font-semibold text-zinc-700 w-[25%]">
                    Managed Notification SaaS
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-5 font-bold text-blue-700 bg-blue-50/70 border-l border-blue-200/80 w-[30%]"
                  >
                    Convey (Self-Hosted)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/80">
                {comparisonRows.map((row) => (
                  <tr key={row.capability} className="hover:bg-zinc-50/60 transition-colors">
                    <th scope="row" className="py-3.5 px-5 font-semibold text-zinc-950 align-top">
                      {row.capability}
                    </th>
                    <td className="py-3.5 px-5 text-zinc-600 align-top">
                      <span className="inline-flex items-start gap-2">
                        {row.diy.tone === 'bad' ? (
                          <X className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{row.diy.label}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-zinc-600 align-top">
                      <span className="inline-flex items-start gap-2">
                        {row.saas.tone === 'bad' ? (
                          <X className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{row.saas.label}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-zinc-950 font-medium bg-blue-50/35 border-l border-blue-200/80 align-top">
                      <span className="inline-flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{row.convey}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        {/* Asymmetric Split: 4 Capability Tiles + WhatsApp 24h ROI Estimator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: 4 Editorial Capability Tiles */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
            {capabilityTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.title}
                  className="p-4 sm:p-5 rounded-2xl border border-zinc-200 bg-white hover:border-zinc-300 transition-colors flex items-start gap-3.5 shadow-[0_1px_2px_rgba(9,9,11,0.03)]"
                >
                  <div className="w-9 h-9 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-900 shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-zinc-950 font-display">{tile.title}</h3>
                    <p className="text-xs text-zinc-600 leading-relaxed">{tile.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: WhatsApp 24h Service-Window Estimator */}
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 bg-[#f8f9fb] p-5 sm:p-7 flex flex-col justify-between space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-emerald-700 font-semibold">
                  WhatsApp 24h Session Conversion
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-zinc-950 font-display">
                  Cut Template Fees Inside Active 24h Service Windows
                </h3>
              </div>
              <Badge variant="outline" size="sm">
                Modeled Estimate
              </Badge>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${uid}-volume`} className="font-medium text-zinc-700">
                    Monthly WhatsApp Dispatches
                  </label>
                  <span className="font-mono font-bold text-zinc-950">{formatNumber(monthlyVolume)} msgs/mo</span>
                </div>
                <input
                  id={`${uid}-volume`}
                  type="range"
                  min="10000"
                  max="2000000"
                  step="10000"
                  value={monthlyVolume}
                  onChange={(e) => setMonthlyVolume(Number(e.target.value))}
                  className="w-full h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-950"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${uid}-share`} className="font-medium text-zinc-700">
                    Eligible Active-Session Share
                  </label>
                  <span className="font-mono font-bold text-emerald-700">{engagementRate}% in 24h</span>
                </div>
                <input
                  id={`${uid}-share`}
                  type="range"
                  min="5"
                  max="90"
                  step="5"
                  value={engagementRate}
                  onChange={(e) => setEngagementRate(Number(e.target.value))}
                  className="w-full h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${uid}-fee`} className="font-medium text-zinc-700">
                    Assumed Template Fee
                  </label>
                  <span className="font-mono font-bold text-blue-700">${templateFee.toFixed(3)}/msg</span>
                </div>
                <input
                  id={`${uid}-fee`}
                  type="range"
                  min="0.03"
                  max="0.09"
                  step="0.005"
                  value={templateFee}
                  onChange={(e) => setTemplateFee(Number(e.target.value))}
                  className="w-full h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
            </div>

            {/* Obsidian Readout Card */}
            <div className="rounded-xl bg-[#0b0f17] border border-slate-800 p-4 sm:p-5 text-white space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-emerald-400 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Annualized Modeled Difference</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1">
                    {formatCurrency(annualSavings)} <span className="text-xs font-normal text-slate-400">/ year</span>
                  </div>
                </div>
                <div className="text-right text-xs font-mono">
                  <div className="text-emerald-300 font-bold">{formatCurrency(monthlySavings)}/mo</div>
                  <div className="text-slate-400">{savingsPercent}% fewer billed templates</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                Requires <code className="text-slate-200">sessionOptimization.enabled</code>, a tracked inbound reply
                within 24h, and template body text. Verify actual fees with your provider.
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
