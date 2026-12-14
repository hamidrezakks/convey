import { Activity, BellRing, Cpu, Globe, RotateCcw, Server, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { Badge } from '../ui/Badge';

export function FeatureGrid() {
  const features = [
    {
      icon: Cpu,
      title: 'Bun 1.4.5 + Hono + Zod v4',
      tag: 'Core Runtime',
      description:
        'Strict Zod v4 schema validation, Hono HTTP routing, Scalar OpenAPI docs at /swagger, and kernel socket balancing.',
    },
    {
      icon: Zap,
      title: 'Owner-Token Idempotency',
      tag: '24h Retention',
      description:
        'Team- and sandbox-scoped SET NX reservations with Lua owner-token release protection and 409 conflict detection.',
    },
    {
      icon: ShieldCheck,
      title: 'AES-256-GCM + Masked PII',
      tag: 'Encryption',
      description:
        'HKDF envelope encryption at rest for recipients and payloads, masked PII metadata, and automatic DLQ re-encryption.',
    },
    {
      icon: Activity,
      title: 'Sharded Outbox & Bulk Webhooks',
      tag: 'PostgreSQL 18',
      description:
        '16 Murmur32v3 virtual shards with FOR UPDATE SKIP LOCKED polling and parallel BullMQ addBulk webhook dispatch.',
    },
    {
      icon: Globe,
      title: 'Go Recipient Gateway',
      tag: 'Sonic + Fiber',
      description:
        'Optional Go proxy resolving userId via batched customer lookups (100 → 1 calls), compiled routes, and scratch pools.',
    },
    {
      icon: RotateCcw,
      title: 'Circuits, Fallbacks & DRR',
      tag: 'Resilience',
      description:
        'Declarative fallback rules, stepped half-open provider recovery ramps, and Deficit Round Robin tenant queues.',
    },
    {
      icon: Server,
      title: 'API & Worker Split',
      tag: 'CONVEY_ROLE',
      description:
        'Run stateless HTTP ingestion and BullMQ/outbox workers in separate replicas with PostgreSQL advisory locks.',
    },
    {
      icon: BellRing,
      title: 'Console & Plugins (RFC 8058)',
      tag: 'Ecosystem',
      description:
        'React Operator Console plus optional @convey/plugins for in-app SSE inbox feeds and one-click email unsubscribe.',
    },
  ];

  return (
    <section className="py-16 sm:py-20 bg-[#070b12]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Core Capabilities</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Engineered for Reliability, Not Guesswork
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Standalone messaging infrastructure with explicit security boundaries, independent API/worker scaling, and
            zero external runtime dependencies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="p-5 rounded-2xl border border-slate-800 bg-[#090d16]/70 hover:bg-[#0e1626]/90 hover:border-slate-700 transition-all space-y-3 shadow-lg group glass-panel-hover"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <Badge variant="outline" size="sm" className="text-[10px] font-mono">
                    {f.tag}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-100 group-hover:text-sky-300 transition-colors">
                    {f.title}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{f.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
