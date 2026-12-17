import { ExternalLink, Zap } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '../ui/Badge';

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-[#f8f9fb] text-zinc-600 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-12">
          {/* Col 1: Brand & Tagline */}
          <div className="sm:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center">
                <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
              </div>
              <span className="text-base font-extrabold text-zinc-950 tracking-tight font-display">CONVEY</span>
            </div>
            <p className="text-zinc-600 text-xs leading-relaxed max-w-sm">
              Self-hosted, pre-release communication infrastructure with an optional Go recipient gateway. Built with
              Bun 1.4.5, Hono + Zod v4, PostgreSQL 18, and BullMQ.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="success" size="sm" className="text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Pre-release Candidate
              </Badge>
              <Badge variant="outline" size="sm" className="text-[10px] font-mono">
                Mock-Qualified
              </Badge>
            </div>
          </div>

          {/* Col 2: Documentation */}
          <div className="space-y-3">
            <h4 className="font-semibold text-zinc-950 text-xs uppercase tracking-wider font-mono">Documentation</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/docs/quickstart" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Quickstart Runbook
                </Link>
              </li>
              <li>
                <Link href="/docs/architecture" className="hover:text-zinc-950 transition-colors block py-0.5">
                  System Architecture
                </Link>
              </li>
              <li>
                <Link href="/docs/gateway" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Go Recipient Gateway
                </Link>
              </li>
              <li>
                <Link href="/docs/configuration" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Configuration (.env)
                </Link>
              </li>
              <li>
                <Link href="/docs/api-reference" className="hover:text-zinc-950 transition-colors block py-0.5">
                  REST API Specification
                </Link>
              </li>
              <li>
                <Link href="/docs/providers" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Provider Catalog &amp; Readiness
                </Link>
              </li>
              <li>
                <a href="/llms.txt" className="hover:text-zinc-950 transition-colors block py-0.5">
                  LLM documentation
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3: Examples & Guides */}
          <div className="space-y-3">
            <h4 className="font-semibold text-zinc-950 text-xs uppercase tracking-wider font-mono">
              Examples &amp; Guides
            </h4>
            <ul className="space-y-2">
              <li>
                <Link href="/docs/examples" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Core Examples (4 Langs)
                </Link>
              </li>
              <li>
                <Link href="/docs/channel-examples" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Channel Payloads
                </Link>
              </li>
              <li>
                <Link href="/docs/cookbook" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Integration Cookbook
                </Link>
              </li>
              <li>
                <Link href="/docs/plugins-examples" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Inbox &amp; Preferences Plugins
                </Link>
              </li>
              <li>
                <Link href="/docs/webhooks" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Inbound Webhooks &amp; DLR
                </Link>
              </li>
              <li>
                <Link href="/docs/benchmarks" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Benchmark Evidence
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Ecosystem */}
          <div className="space-y-3">
            <h4 className="font-semibold text-zinc-950 text-xs uppercase tracking-wider font-mono">Ecosystem</h4>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/docs/quickstart#start-the-operator-console"
                  className="hover:text-zinc-950 transition-colors block py-0.5"
                >
                  Operator Console Setup
                </Link>
              </li>
              <li>
                <Link href="/docs/sdks" className="hover:text-zinc-950 transition-colors block py-0.5">
                  TypeScript, Python &amp; Go SDKs
                </Link>
              </li>
              <li>
                <Link href="/docs/deployment" className="hover:text-zinc-950 transition-colors block py-0.5">
                  Deployment &amp; Operations
                </Link>
              </li>
              <li>
                <a
                  href="https://github.com/hamidrezakks/convey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-zinc-950 transition-colors inline-flex items-center gap-1 py-0.5"
                >
                  <span>GitHub Repository</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-zinc-500 text-center sm:text-left">
          <div>&copy; {new Date().getFullYear()} Convey Engineering. Self-Hosted Communication Infrastructure.</div>
          <div className="font-mono text-zinc-500">HTTP 202 = Durable Outbox Acceptance</div>
        </div>
      </div>
    </footer>
  );
}
