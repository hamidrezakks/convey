'use client';

import { ArrowUpRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import type { WebsiteProvider } from '@/lib/providers';
import { Badge } from '../ui/Badge';

const pageSize = 12;

export function ProofAndProvidersSection({ providers }: { providers: WebsiteProvider[] }) {
  const [limit, setLimit] = useState(pageSize);
  const [status, setStatus] = useState('All statuses');
  const channels = ['All', 'Email', 'SMS', 'WhatsApp', 'Push', 'Chat', 'Tools'];
  const searchId = useId();
  const [activeChannel, setActiveChannel] = useState('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showMicroBench, setShowMicroBench] = useState<boolean>(false);

  const terms = searchQuery.trim().toLowerCase().split(/\s+/);
  const filtered = providers.filter((p) => {
    if (activeChannel !== 'All' && activeChannel !== p.group) return false;
    if (status !== 'All statuses' && status !== p.status) return false;
    const text = [p.name, p.id, p.channel, p.group, ...p.fields].join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  });

  return (
    <section className="py-16 sm:py-24 bg-[#f8f9fb] border-y border-zinc-200/90">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Part 1: Measured Local Benchmarks */}
        <div id="benchmarks" className="space-y-8 scroll-mt-16">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
                Reproducible Local Benchmarks
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
                Measured Server Acceptance &amp; Gateway Speed
              </h2>
              <p className="text-sm sm:text-base text-zinc-600">
                Measured on macOS ARM64 against local PostgreSQL 18, Redis 7.4, and mock providers (Sep–Oct 2026). Local
                acceptance measures ingestion speed, not live third-party vendor delivery.
              </p>
            </div>
            <Link
              href="/docs/benchmarks"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 shrink-0"
            >
              <span>Reproduce Methodology &amp; Limits</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Oversized Editorial Metric Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-zinc-950">27.76 ms</div>
              <div className="text-xs font-semibold text-zinc-800">Burst Acceptance (p95)</div>
              <div className="text-[11px] text-zinc-500 font-mono">p99: 51.43 ms · 200 req @ c10</div>
            </div>
            <div className="p-5 rounded-2xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-zinc-950">91.41 ms</div>
              <div className="text-xs font-semibold text-zinc-800">Sustained Acceptance (p95)</div>
              <div className="text-[11px] text-zinc-500 font-mono">1,000 req @ 50 req/s (&lt;250ms gate)</div>
            </div>
            <div className="p-5 rounded-2xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-blue-600">14 ns · 0 B</div>
              <div className="text-xs font-semibold text-zinc-800">Gateway Route Allowlist</div>
              <div className="text-[11px] text-zinc-500 font-mono">~36× faster · 0 heap allocations</div>
            </div>
            <div className="p-5 rounded-2xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-700">-53% time</div>
              <div className="text-xs font-semibold text-zinc-800">100→1 Batched Lookup</div>
              <div className="text-[11px] text-zinc-500 font-mono">100 calls → 1 call (0.693 ms)</div>
            </div>
          </div>

          {/* Go Gateway Table + Optional Isolated Micro-Engine Toggle */}
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-5 py-3 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-zinc-800">
                Go Recipient Gateway Benchmarks (Go 1.27.1 · Apple M5 Max)
              </span>
              <button
                type="button"
                onClick={() => setShowMicroBench(!showMicroBench)}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                {showMicroBench ? 'Hide Historical Micro-Engine Ops' : 'Show Historical Micro-Engine Ops'}
              </button>
            </div>
            <div className="overflow-x-auto touch-scroll">
              <table className="w-full text-left text-xs border-collapse font-mono min-w-[600px]">
                <caption className="sr-only">Go Recipient Gateway local benchmark results</caption>
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th scope="col" className="py-2.5 px-5 font-semibold">
                      Workload
                    </th>
                    <th scope="col" className="py-2.5 px-5 font-semibold">
                      Baseline
                    </th>
                    <th scope="col" className="py-2.5 px-5 font-semibold">
                      Optimized
                    </th>
                    <th scope="col" className="py-2.5 px-5 font-semibold">
                      Delta
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-zinc-700">
                  <tr>
                    <td className="py-2.5 px-5 font-semibold text-zinc-950">100-user lookup burst</td>
                    <td className="py-2.5 px-5">100 HTTP calls · 1.479 ms</td>
                    <td className="py-2.5 px-5 text-emerald-700 font-bold">1 HTTP call · 0.693 ms</td>
                    <td className="py-2.5 px-5 text-blue-700">-99% calls · -53% time</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-5 font-semibold text-zinc-950">Route allowlist (/v1/messages)</td>
                    <td className="py-2.5 px-5">531–549 ns/op · 800 B/op</td>
                    <td className="py-2.5 px-5 text-emerald-700 font-bold">14–15 ns/op · 0 B/op</td>
                    <td className="py-2.5 px-5 text-blue-700">~36× faster · 0 allocs</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-5 font-semibold text-zinc-950">100-message bulk enrichment</td>
                    <td className="py-2.5 px-5">619,005 ns/op · 549,934 B/op</td>
                    <td className="py-2.5 px-5 text-emerald-700 font-bold">445,725 ns/op · 371,720 B/op</td>
                    <td className="py-2.5 px-5 text-blue-700">-28% CPU · -32% bytes</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {showMicroBench && (
              <div className="border-t border-zinc-200 bg-zinc-50/50 p-5 space-y-2">
                <div className="text-[11px] font-mono text-zinc-500">
                  Isolated micro-engine ops (cannot be summed as end-to-end throughput):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                  <div className="p-3 rounded-xl bg-white border border-zinc-200">
                    <div className="text-zinc-500">Murmur32v3 Shard Router</div>
                    <div className="font-bold text-zinc-950 mt-0.5">5,258,082 ops/s (&lt;0.001ms)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-zinc-200">
                    <div className="text-zinc-500">AES-256-GCM Envelope</div>
                    <div className="font-bold text-zinc-950 mt-0.5">281,162 ops/s (0.007ms p95)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-zinc-200">
                    <div className="text-zinc-500">Redis SET NX Idempotency</div>
                    <div className="font-bold text-zinc-950 mt-0.5">13,741 ops/s (0.082ms p95)</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Part 2: Readiness-Gated Provider Registry */}
        <div id="providers" className="space-y-6 pt-8 border-t border-zinc-200 scroll-mt-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
                Provider directory
              </div>
              <h3 className="text-xl sm:text-3xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
                {providers.length} provider integrations
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600">
                {providers.filter((p) => p.status === 'Offline tested').length} adapters have passed offline contract
                tests. {providers.filter((p) => p.status === 'Disabled').length} SMS adapters are disabled. Verify live
                delivery with your own account before production use.
              </p>
            </div>

            <Link
              href="/docs/providers"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 shrink-0"
            >
              <span>Full Catalog &amp; Registration Payloads</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <fieldset
              aria-label="Filter providers by channel"
              className="min-w-0 flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-white p-1"
            >
              {channels.map((channel) => (
                <button
                  key={channel}
                  type="button"
                  aria-pressed={activeChannel === channel}
                  onClick={() => {
                    setActiveChannel(channel);
                    setLimit(pageSize);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${activeChannel === channel ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'}`}
                >
                  {channel}
                </button>
              ))}
            </fieldset>
            <select
              aria-label="Filter by readiness"
              className="bg-white text-xs text-zinc-800 rounded-xl border border-zinc-200 p-2.5 sm:ml-auto"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setLimit(pageSize);
              }}
            >
              {['All statuses', 'Offline tested', 'Unverified', 'Disabled'].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <div className="relative grow sm:max-w-xs">
              <label htmlFor={searchId} className="sr-only">
                Search providers
              </label>
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id={searchId}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setLimit(pageSize);
                }}
                placeholder="Search by name, ID or field"
                className="w-full bg-white border border-zinc-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-zinc-900"
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-zinc-600">
            <span role="status">
              {filtered.length
                ? `Showing ${Math.min(limit, filtered.length)} of ${filtered.length} integrations`
                : 'No integrations match these filters.'}
            </span>
            {(searchQuery || activeChannel !== 'All' || status !== 'All statuses') && (
              <button
                type="button"
                className="text-blue-700 font-semibold cursor-pointer"
                onClick={() => {
                  setSearchQuery('');
                  setActiveChannel('All');
                  setStatus('All statuses');
                  setLimit(pageSize);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.slice(0, limit).map((provider) => (
              <li
                key={`${provider.channel}:${provider.id}`}
                className="flex flex-col gap-3 p-4 rounded-xl border border-zinc-200 bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase text-zinc-500">{provider.channel}</span>
                  <Badge
                    variant={
                      provider.status === 'Disabled'
                        ? 'warning'
                        : provider.status === 'Offline tested'
                          ? 'success'
                          : 'outline'
                    }
                    size="sm"
                  >
                    {provider.status}
                  </Badge>
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-950">
                    <Link className="hover:underline" href={`/docs/integrations/${provider.slug}`} prefetch={false}>
                      {provider.name} →
                    </Link>
                  </h4>
                  <code className="text-xs text-blue-700">{provider.id}</code>
                </div>
                <p className="mt-auto pt-2 border-t border-zinc-100 text-xs leading-relaxed text-zinc-600">
                  {provider.fields.join(' · ') || 'Optional configuration'}
                </p>
              </li>
            ))}
          </ul>
          {limit < filtered.length && (
            <button
              type="button"
              className="block mx-auto bg-white rounded-xl px-5 py-2.5 border border-zinc-300 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer"
              onClick={() => setLimit(filtered.length)}
            >
              Show all {filtered.length} integrations
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
