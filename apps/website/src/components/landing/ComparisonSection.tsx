import { Check, Coins, Lock, Minus, ShieldCheck, Wrench, X } from 'lucide-react';
import { Badge } from '../ui/Badge';

interface ComparisonRow {
  capability: string;
  diy: { label: string; tone: 'bad' | 'warn' };
  saas: { label: string; tone: 'bad' | 'warn' };
  convey: string;
}

const comparisonRows: ComparisonRow[] = [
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

const painCards = [
  {
    icon: Wrench,
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
    title: 'No more fragile notification glue',
    body: 'Replace ad-hoc retry workers, duplicate-send bugs, and per-vendor webhook parsers with one durable outbox and idempotency contract.',
  },
  {
    icon: Coins,
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    title: 'No per-message SaaS markup',
    body: 'Connect your own Resend, Twilio, Meta WhatsApp, FCM, or Slack credentials directly—plus cut template charges with opt-in 24h WhatsApp session conversion.',
  },
  {
    icon: Lock,
    accent: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
    title: 'Zero third-party PII custody',
    body: 'Keep emails, phone numbers, and message payloads inside your own VPC encrypted with AES-256-GCM + HKDF and masked outside _encryptedEnvelope.',
  },
];

export function ComparisonSection() {
  return (
    <section id="why-convey" className="py-16 sm:py-20 bg-[#080c14] border-t border-b border-slate-800/80 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
        {/* Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Why Teams Switch to Convey</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Built to Replace Brittle Glue and Per-Send SaaS Taxes
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Keep the ergonomics of a unified messaging API without giving up database durability, PII ownership, or
            direct provider economics.
          </p>
        </div>

        {/* Pain -> Solution 3-Card Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {painCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="p-5 sm:p-6 rounded-2xl border border-slate-800 bg-[#0a0f1c] space-y-3 glass-panel-hover"
              >
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-white font-display">{card.title}</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{card.body}</p>
              </div>
            );
          })}
        </div>

        {/* 3-Column Comparison Matrix */}
        <div className="rounded-2xl border border-slate-800 bg-[#090d16] overflow-hidden shadow-2xl">
          <section
            aria-label="Comparison between DIY provider glue, Managed notification SaaS, and Convey"
            className="overflow-x-auto touch-scroll"
          >
            <table className="w-full text-left text-xs border-collapse min-w-[720px]">
              <caption className="sr-only">
                Architectural and operational comparison of DIY provider glue, Managed Notification SaaS, and Convey
              </caption>
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70">
                  <th scope="col" className="py-3.5 px-4 sm:px-5 font-mono text-slate-400 font-semibold w-[20%]">
                    Capability
                  </th>
                  <th scope="col" className="py-3.5 px-4 sm:px-5 font-semibold text-slate-300 w-[25%]">
                    DIY Provider Glue
                  </th>
                  <th scope="col" className="py-3.5 px-4 sm:px-5 font-semibold text-slate-300 w-[25%]">
                    Managed Notification SaaS
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 sm:px-5 font-semibold text-sky-300 bg-sky-500/10 border-l border-sky-500/20 w-[30%]"
                  >
                    Convey (Self-Hosted)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {comparisonRows.map((row) => (
                  <tr key={row.capability} className="hover:bg-slate-900/40 transition-colors">
                    <th scope="row" className="py-3.5 px-4 sm:px-5 font-semibold text-slate-100 align-top">
                      {row.capability}
                    </th>
                    <td className="py-3.5 px-4 sm:px-5 text-slate-400 align-top">
                      <span className="inline-flex items-start gap-2">
                        {row.diy.tone === 'bad' ? (
                          <X className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{row.diy.label}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 sm:px-5 text-slate-400 align-top">
                      <span className="inline-flex items-start gap-2">
                        {row.saas.tone === 'bad' ? (
                          <X className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{row.saas.label}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 sm:px-5 text-slate-100 bg-sky-500/[0.04] border-l border-sky-500/20 align-top">
                      <span className="inline-flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{row.convey}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </section>
  );
}
