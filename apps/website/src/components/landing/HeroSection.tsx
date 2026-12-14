'use client';

import { ArrowRight, Check, Code2, Copy, Play, Rocket, ShieldCheck, Terminal } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { copyToClipboard } from '../../lib/utils';
import { Button } from '../ui/Button';
import { CodeBlock } from '../ui/CodeBlock';

type HeroTab = 'ts' | 'curl' | 'py' | 'go' | 'local';

const heroTabs: {
  id: HeroTab;
  label: string;
  filename: string;
  lang: CodeLanguage;
  code: string;
  footerNote: string;
}[] = [
  {
    id: 'ts',
    label: 'TypeScript',
    filename: 'send-otp.ts (@convey/sdk)',
    lang: 'ts',
    code: `import { Channel, Convey, MessagePriority } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'auth',
});

const accepted = await convey.messages.send({
  channel: Channel.SMS,
  recipient: '+14155550192',
  userId: 'usr_9041',
  category: 'SECURITY',
  priority: MessagePriority.CRITICAL,
  idempotencyKey: 'otp-login-9041',
  content: { body: 'Your verification code is 849201.' },
});

console.log(accepted.messageId, accepted.state);
// -> msg_01J0N7C0W7X2R6S8V9Q9B1E4G3  accepted`,
    footerNote: 'Typed SDKs normalize into the canonical wire contract.',
  },
  {
    id: 'curl',
    label: 'cURL',
    filename: 'POST /v1/messages',
    lang: 'bash',
    code: `curl -X POST http://localhost:3000/v1/messages \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "idempotencyKey": "otp-login-9041",
    "userId": "usr_9041",
    "team": "auth",
    "category": "SECURITY",
    "country": "US",
    "priority": "critical",
    "recipients": { "phone": "+14155550192" },
    "channels": [{ "channel": "sms", "content": { "text": "Your verification code is 849201." } }]
  }'`,
    footerNote: '1 Redis SET NX (owner-token guarded) + 1 PostgreSQL 18 outbox transaction.',
  },
  {
    id: 'py',
    label: 'Python',
    filename: 'send_otp.py (convey-sdk)',
    lang: 'py',
    code: `import os
from convey import Channel, Convey, MessagePriority

client = Convey(
    api_key=os.environ["CONVEY_API_KEY"],
    base_url=os.environ.get("CONVEY_BASE_URL", "http://localhost:3000"),
    team_id="auth",
)

accepted = client.messages.send(
    channel=Channel.SMS,
    recipient="+14155550192",
    user_id="usr_9041",
    category="SECURITY",
    priority=MessagePriority.CRITICAL,
    idempotency_key="otp-login-9041",
    content={"body": "Your verification code is 849201."},
)

print(accepted.message_id, accepted.state)`,
    footerNote: 'Sync Convey and AsyncConvey clients with full-jitter retries.',
  },
  {
    id: 'go',
    label: 'Go',
    filename: 'main.go (packages/sdk-go)',
    lang: 'go',
    code: `package main

import (
	"context"
	"fmt"
	"os"

	convey "github.com/hamidrezakks/convey/packages/sdk-go"
)

func main() {
	client := convey.NewClient(os.Getenv("CONVEY_API_KEY"),
		convey.WithBaseURL("http://localhost:3000"),
		convey.WithTeamID("auth"),
	)
	res, err := client.Messages.Send(context.Background(), convey.SendMessageRequest{
		Channel:        convey.ChannelSMS,
		Recipient:      "+14155550192",
		UserID:         "usr_9041",
		Category:       "SECURITY",
		Priority:       convey.PriorityCritical,
		IdempotencyKey: "otp-login-9041",
		Content:        &convey.MessageContent{Body: "Your verification code is 849201."},
	})
	if err != nil {
		panic(err)
	}
	fmt.Println(res.MessageID, res.State)
}`,
    footerNote: 'Zero-dependency Go SDK with HTTP/2 pooling and W3C traceparent.',
  },
  {
    id: 'local',
    label: '30s Local',
    filename: 'Zero-dependency simulator',
    lang: 'bash',
    code: `# Option A: Try the Go Gateway + customer simulator (no DB or Redis)
bun run mock:gateway
GATEWAY_URL=http://127.0.0.1:<PORT> CONVEY_API_KEY=demo-key \\
  bun apps/gateway/examples/send.ts

# Option B: Full server (Bun 1.4.5 + Hono + PG 18 + Redis)
bun install --frozen-lockfile && cp .env.example .env
bun run db:migrate && bun run dev:server`,
    footerNote: 'Scalar OpenAPI UI at /swagger · Health probes at /health/readiness.',
  },
];

const SIM_STEPS = ['1. Redis SET NX (0.06ms)', '2. AES-256-GCM Envelope', '3. PG 18 Outbox Tx', '202 msg_01J0N7C0W7X2'];

export function HeroSection() {
  const [activeTab, setActiveTab] = useState<HeroTab>('ts');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [simStep, setSimStep] = useState<number>(4);
  const [isSimulating, setIsSimulating] = useState(false);

  const currentTab = heroTabs.find((t) => t.id === activeTab) ?? heroTabs[0];

  useEffect(() => {
    if (!isSimulating) return;
    if (simStep >= SIM_STEPS.length) {
      setIsSimulating(false);
      return;
    }
    const timer = setTimeout(() => {
      setSimStep((prev) => prev + 1);
    }, 320);
    return () => clearTimeout(timer);
  }, [isSimulating, simStep]);

  const handleSimulate = () => {
    setSimStep(1);
    setIsSimulating(true);
  };

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(currentTab.code);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCopyCmd = async () => {
    const ok = await copyToClipboard('bun run mock:gateway');
    if (ok) {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  return (
    <section className="relative bg-white overflow-hidden">
      <div className="absolute inset-0 bg-editorial-grid opacity-80 pointer-events-none" aria-hidden="true" />
      <div className="absolute inset-0 bg-editorial-hero pointer-events-none" aria-hidden="true" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-12 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20 z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Crisp Editorial Copy */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" aria-hidden="true" />
              <span>Self-Hosted Communication Infrastructure</span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-[56px] font-extrabold text-zinc-950 tracking-[-0.03em] font-display leading-[1.05]">
              One self-hosted API for every customer message. <span className="text-blue-600">Own the pipeline.</span>
            </h1>

            <p className="text-base sm:text-lg text-zinc-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Send Email, SMS, WhatsApp, Push, and Chat with transactional{' '}
              <code className="font-mono text-xs sm:text-sm bg-zinc-100 text-zinc-900 px-1.5 py-0.5 rounded border border-zinc-200">
                202
              </code>{' '}
              outbox durability, AES-256-GCM PII encryption, automatic channel fallback, and zero per-message SaaS
              markup.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <Link href="/docs/quickstart" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="primary"
                  className="w-full sm:w-auto"
                  leftIcon={<Rocket className="w-4 h-4" aria-hidden="true" />}
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Start Quickstart
                </Button>
              </Link>
              <Link href="/docs/examples" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto"
                  leftIcon={<Code2 className="w-4 h-4 text-blue-600" aria-hidden="true" />}
                >
                  Browse 4-Lang Examples
                </Button>
              </Link>
            </div>

            {/* Inline Copyable 30s Command Pill */}
            <div className="pt-1 flex justify-center lg:justify-start">
              <div className="inline-flex items-center gap-2.5 pl-3.5 pr-2 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50/90 text-xs font-mono text-zinc-700 shadow-xs">
                <Terminal className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                <span className="text-zinc-400 select-none">$</span>
                <code className="text-zinc-950 font-medium">bun run mock:gateway</code>
                <button
                  type="button"
                  onClick={handleCopyCmd}
                  aria-label="Copy mock gateway command"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 text-[11px] font-sans font-medium cursor-pointer transition-colors"
                >
                  {copiedCmd ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Floating Obsidian Terminal Window */}
          <div className="lg:col-span-6">
            <div className="obsidian-window rounded-2xl overflow-hidden">
              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-[#121826] border-b border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 truncate ml-1">{currentTab.filename}</span>
                </div>

                <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end min-w-0">
                  <div
                    role="tablist"
                    aria-label="Quickstart examples"
                    className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto touch-scroll min-w-0"
                  >
                    {heroTabs.map((tab) => {
                      const selected = tab.id === activeTab;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => setActiveTab(tab.id)}
                          className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap min-h-[28px] shrink-0 ${
                            selected
                              ? 'bg-blue-500/20 text-sky-300 font-semibold border border-sky-500/30'
                              : 'text-slate-400 hover:text-slate-200 border border-transparent'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label={`Copy ${currentTab.label} snippet`}
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-medium border border-slate-700/60 cursor-pointer shrink-0 min-h-[28px]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-slate-400" aria-hidden="true" />
                        <span className="hidden sm:inline">Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Code Window */}
              <div role="tabpanel" className="p-4 sm:p-5 bg-[#0b0f17] overflow-x-auto touch-scroll min-h-[290px]">
                <CodeBlock code={currentTab.code} lang={currentTab.lang} />
              </div>

              {/* Interactive Live Pipeline Readout Footer */}
              <div className="px-3.5 sm:px-4 py-2.5 bg-[#0f1522] border-t border-slate-800/90 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    {SIM_STEPS.map((label, idx) => {
                      const active = simStep > idx;
                      const isFinal = idx === SIM_STEPS.length - 1;
                      return (
                        <span
                          key={label}
                          className={`px-2 py-0.5 rounded border transition-all duration-200 ${
                            active
                              ? isFinal
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold'
                                : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                          }`}
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleSimulate}
                    disabled={isSimulating}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-[11px] font-mono font-semibold cursor-pointer transition-colors shrink-0 min-h-[28px]"
                  >
                    <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>{isSimulating ? 'Running...' : 'Simulate'}</span>
                  </button>
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">{currentTab.footerNote}</div>
                <span className="sr-only" aria-live="polite">
                  {copiedCode || copiedCmd ? 'Copied to clipboard' : ''}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Hairline Proof Strip */}
      <div className="relative border-t border-zinc-200 bg-white/95 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
            <div className="py-5 pr-4 lg:px-6 first:pl-0">
              <div className="text-lg sm:text-xl font-bold font-mono text-zinc-950">HTTP 202</div>
              <div className="text-xs font-semibold text-zinc-800 mt-0.5">Transactional PG 18 Outbox</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">1 Redis SET NX + 1 Postgres commit</div>
            </div>
            <div className="py-5 pl-4 lg:px-6">
              <div className="text-lg sm:text-xl font-bold font-mono text-blue-600">100 → 1</div>
              <div className="text-xs font-semibold text-zinc-800 mt-0.5">Go Recipient Gateway</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">Batched userId lookup with Sonic + Fiber</div>
            </div>
            <div className="py-5 pr-4 lg:px-6">
              <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 flex items-center gap-1.5">
                <span>AES-256-GCM</span>
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              </div>
              <div className="text-xs font-semibold text-zinc-800 mt-0.5">Zero-Trust Envelopes</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">HKDF encryption &amp; masked metadata</div>
            </div>
            <div className="py-5 pl-4 lg:px-6 last:pr-0">
              <div className="text-lg sm:text-xl font-bold font-mono text-zinc-950">TS · Py · Go</div>
              <div className="text-xs font-semibold text-zinc-800 mt-0.5">Typed SDKs + OpenAPI</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">Canonical wire schema + Scalar UI</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
