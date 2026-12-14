'use client';

import { ArrowRight, BookOpen, Check, Code2, Copy, Terminal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { copyToClipboard } from '../../lib/utils';
import { Button } from '../ui/Button';

const TRYOUT_COMMAND = 'bun run mock:gateway';

export function FinalCtaSection() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(TRYOUT_COMMAND);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section className="py-16 sm:py-20 bg-[#080c14] border-t border-slate-800/80 relative overflow-hidden">
      <div className="absolute inset-0 bg-grid-pattern opacity-25 pointer-events-none" aria-hidden="true" />

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-sky-500/25 bg-gradient-to-br from-[#0c1424] via-[#090d16] to-[#0b1020] p-6 sm:p-10 lg:p-12 text-center space-y-6 shadow-2xl">
          <div className="space-y-3 max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
              Evaluate Convey Locally in 30 Seconds
            </h2>
            <p className="text-xs sm:text-base text-slate-300 leading-relaxed">
              Start the zero-dependency Go Gateway simulator right from the repository root, or spin up the full Bun +
              PostgreSQL 18 + BullMQ stack with one migration command.
            </p>
          </div>

          {/* Copyable Tryout Pill */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-4 py-2.5 rounded-2xl border border-slate-700/80 bg-[#060911] font-mono text-xs sm:text-sm text-slate-200 max-w-full">
            <Terminal className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <code className="text-sky-300 select-all">{TRYOUT_COMMAND}</code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy tryout command"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans font-medium border border-slate-700 cursor-pointer min-h-[32px]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Command copied to clipboard' : ''}
            </span>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <Link href="/docs/quickstart" className="w-full sm:w-auto">
              <Button
                size="lg"
                variant="primary"
                className="w-full sm:w-auto"
                leftIcon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Start Quickstart
              </Button>
            </Link>
            <Link href="/docs/examples" className="w-full sm:w-auto">
              <Button
                size="lg"
                variant="secondary"
                className="w-full sm:w-auto"
                leftIcon={<Code2 className="w-4 h-4 text-sky-400" aria-hidden="true" />}
              >
                Explore 4-Lang Examples
              </Button>
            </Link>
            <a
              href="https://github.com/hamidrezakks/convey"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto"
            >
              <Button size="lg" variant="outline" className="w-full sm:w-auto">
                View on GitHub
              </Button>
            </a>
          </div>

          <p className="text-[11px] font-mono text-slate-400 pt-2">
            Pre-release · Single-region mock-qualified · Readiness-gated provider adapters
          </p>
        </div>
      </div>
    </section>
  );
}
