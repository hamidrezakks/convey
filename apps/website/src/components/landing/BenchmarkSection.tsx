import { Activity, BarChart3, Cpu, Globe, Zap } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '../ui/Badge';

export function BenchmarkSection() {
  return (
    <section id="benchmarks" className="py-16 sm:py-20 bg-[#080c14] border-t border-b border-slate-800/80 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        {/* Section Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reproducible Local Benchmarks</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Measured Server Acceptance &amp; Go Gateway Speed
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Reproducible macOS ARM64 runs against local PostgreSQL 18, Redis 7.4, and mock providers (Sep–Oct 2026).
            Measures ingestion acceptance and gateway overhead, not live third-party vendor delivery.
          </p>
        </div>

        {/* Highlight 3-Card Summary: Server Acceptance + Go Gateway */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-800 bg-[#0a0f1c] space-y-3 glass-panel">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Zap className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">27.76 ms</div>
              <div className="text-xs font-semibold text-slate-300">Server Burst Acceptance (p95)</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              200 in-process email requests at concurrency 10 against local PostgreSQL 18 and Redis 7.4 (mock
              providers).
            </p>
            <div className="text-[11px] font-mono text-sky-400 pt-2 border-t border-slate-800/80">
              Burst p99: 51.43 ms · Max: 59.15 ms
            </div>
          </div>

          <div className="p-5 sm:p-6 rounded-2xl border border-slate-800 bg-[#0a0f1c] space-y-3 glass-panel">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Cpu className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">91.41 ms</div>
              <div className="text-xs font-semibold text-slate-300">Sustained Acceptance (p95)</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              1,000 short-email requests at 50 req/s and concurrency 5 over 20.525 s, passing the &lt;250 ms gate.
            </p>
            <div className="text-[11px] font-mono text-cyan-400 pt-2 border-t border-slate-800/80">
              Sustained p99: 123.57 ms · Max: 164.45 ms
            </div>
          </div>

          <div className="p-5 sm:p-6 rounded-2xl border border-slate-800 bg-[#0a0f1c] space-y-3 glass-panel">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">14 ns · 0 B</div>
              <div className="text-xs font-semibold text-slate-300">Go Gateway Route & Batching</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Compiled route allowlist (0 allocs), 100→1 batched lookups (-53% burst time), and Sonic scratch pooling
              (-28% bulk CPU, -32% bytes).
            </p>
            <div className="text-[11px] font-mono text-purple-400 pt-2 border-t border-slate-800/80">
              Go 1.27.1 · Apple M5 Max · 56 simulator checks
            </div>
          </div>
        </div>

        {/* Gateway Optimization Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-[#090d16] overflow-hidden shadow-xl">
          <div className="px-4 sm:px-6 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-200 font-mono">
                Go Recipient Gateway Benchmarks (2026-10-03 & 2026-10-12)
              </span>
            </div>
            <Link
              href="/docs/benchmarks#go-recipient-gateway"
              className="text-[11px] font-mono text-sky-400 hover:underline shrink-0"
            >
              Reproduce &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto touch-scroll">
            <table className="w-full text-left text-xs border-collapse font-mono min-w-[600px]">
              <caption className="sr-only">Go Recipient Gateway local benchmark comparisons</caption>
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                  <th scope="col" className="py-2.5 px-4 font-semibold">
                    Workload
                  </th>
                  <th scope="col" className="py-2.5 px-4 font-semibold">
                    Baseline
                  </th>
                  <th scope="col" className="py-2.5 px-4 font-semibold">
                    Optimized
                  </th>
                  <th scope="col" className="py-2.5 px-4 font-semibold">
                    Delta
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-100">100-user lookup burst</td>
                  <td className="py-2.5 px-4">100 HTTP calls · 1.479 ms</td>
                  <td className="py-2.5 px-4 text-emerald-400 font-bold">1 HTTP call · 0.693 ms</td>
                  <td className="py-2.5 px-4 text-sky-400">-99% calls · -53% time · -63% allocs</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-100">Route allowlist (/v1/messages)</td>
                  <td className="py-2.5 px-4">531–549 ns/op · 800 B/op</td>
                  <td className="py-2.5 px-4 text-emerald-400 font-bold">14–15 ns/op · 0 B/op</td>
                  <td className="py-2.5 px-4 text-sky-400">~36× faster · 0 allocations</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-100">Single message enrichment</td>
                  <td className="py-2.5 px-4">5,651 ns/op · 3,969 B/op</td>
                  <td className="py-2.5 px-4 text-emerald-400 font-bold">4,747 ns/op · 3,812 B/op</td>
                  <td className="py-2.5 px-4 text-sky-400">-16% CPU · 72 &rarr; 50 allocs</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-100">100-message bulk enrichment</td>
                  <td className="py-2.5 px-4">619,005 ns/op · 549,934 B/op</td>
                  <td className="py-2.5 px-4 text-emerald-400 font-bold">445,725 ns/op · 371,720 B/op</td>
                  <td className="py-2.5 px-4 text-sky-400">-28% CPU · -32% allocated bytes</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Historical Micro-Engine Report */}
        <div className="space-y-3">
          <p className="text-xs text-slate-400 leading-relaxed">
            Historical isolated micro-engine numbers below cannot be summed as end-to-end delivery capacity.{' '}
            <Link href="/docs/benchmarks" className="text-sky-400 hover:underline">
              Read full benchmark methodology and limits
            </Link>
            .
          </p>

          <div className="rounded-2xl border border-slate-800 bg-[#090d16] overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-6 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-200 font-mono truncate">
                  Historical Micro-Engine Report
                </span>
              </div>
              <Badge variant="outline" size="sm" className="text-[10px] shrink-0">
                Isolated Ops
              </Badge>
            </div>

            <div className="overflow-x-auto touch-scroll">
              <table className="w-full text-left text-xs border-collapse font-mono min-w-[620px]">
                <caption className="sr-only">Historical isolated micro-engine operation latencies</caption>
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      Subsystem Operation
                    </th>
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      Category
                    </th>
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      Throughput
                    </th>
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      p50
                    </th>
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      p95
                    </th>
                    <th scope="col" className="py-2.5 px-4 font-semibold">
                      p99
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {[
                    {
                      op: 'ConsistentHashShardRouter',
                      cat: 'Murmur32v3',
                      ops: '5,258,082/s',
                      p50: '< 0.001ms',
                      p95: '< 0.001ms',
                      p99: '< 0.001ms',
                    },
                    {
                      op: 'TraceContext.extractOrCreate',
                      cat: 'W3C Tracing',
                      ops: '5,069,708/s',
                      p50: '< 0.001ms',
                      p95: '< 0.001ms',
                      p99: '0.001ms',
                    },
                    {
                      op: 'BoundedLruCache.get & set',
                      cat: 'L1 In-Memory Cache',
                      ops: '3,080,555/s',
                      p50: '< 0.001ms',
                      p95: '< 0.001ms',
                      p99: '0.001ms',
                    },
                    {
                      op: 'DRR Priority Scheduler',
                      cat: 'Deficit Round Robin',
                      ops: '519,244/s',
                      p50: '0.002ms',
                      p95: '0.004ms',
                      p99: '0.008ms',
                    },
                    {
                      op: 'PayloadEncryptionManager',
                      cat: 'AES-256-GCM Envelope',
                      ops: '281,162/s',
                      p50: '0.003ms',
                      p95: '0.007ms',
                      p99: '0.015ms',
                    },
                    {
                      op: 'IdempotencyService.reserve',
                      cat: 'Redis SET NX 1-RTT',
                      ops: '13,741/s',
                      p50: '0.062ms',
                      p95: '0.082ms',
                      p99: '0.148ms',
                    },
                  ].map((row) => (
                    <tr key={row.op} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-slate-100">{row.op}</td>
                      <td className="py-2.5 px-4 text-slate-400 font-sans text-[11px]">{row.cat}</td>
                      <td className="py-2.5 px-4 text-sky-400 font-bold">{row.ops}</td>
                      <td className="py-2.5 px-4 text-slate-300">{row.p50}</td>
                      <td className="py-2.5 px-4 text-slate-300">{row.p95}</td>
                      <td className="py-2.5 px-4 text-emerald-400 font-bold">{row.p99}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
