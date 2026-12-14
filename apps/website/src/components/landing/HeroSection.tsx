'use client';

import { ArrowRight, Check, Code2, Copy, Rocket, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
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
  teamId: 'orders',
});

const accepted = await convey.messages.send({
  channel: Channel.SMS,
  recipient: '+14155552671',
  priority: MessagePriority.CRITICAL,
  idempotencyKey: 'order-482-confirm',
  content: { body: 'Order #482 confirmed.' },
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
    "idempotencyKey": "order-482-confirm",
    "userId": "customer-482",
    "team": "orders",
    "category": "transactional",
    "country": "US",
    "recipients": { "phone": "+14155552671" },
    "channels": [{ "channel": "sms", "content": { "text": "Order #482 confirmed." } }]
  }'

# 202 Accepted -> { "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3", "state": "accepted" }`,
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
    team_id="orders",
)

accepted = client.messages.send(
    channel=Channel.SMS,
    recipient="+14155552671",
    priority=MessagePriority.CRITICAL,
    idempotency_key="order-482-confirm",
    content={"body": "Order #482 confirmed."},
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
		convey.WithTeamID("orders"),
	)
	res, err := client.Messages.Send(context.Background(), convey.SendMessageRequest{
		Channel:        convey.ChannelSMS,
		Recipient:      "+14155552671",
		Priority:       convey.PriorityCritical,
		IdempotencyKey: "order-482-confirm",
		Content:        &convey.MessageContent{Body: "Order #482 confirmed."},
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
    filename: 'Zero-dependency gateway simulator',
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

export function HeroSection() {
  const [activeTab, setActiveTab] = useState<HeroTab>('ts');
  const [copied, setCopied] = useState(false);

  const currentTab = heroTabs.find((t) => t.id === activeTab) ?? heroTabs[0];

  const handleCopy = async () => {
    const ok = await copyToClipboard(currentTab.code);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section className="relative overflow-hidden pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-16 lg:pb-24 glow-mesh bg-radial-gradient">
      <div className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none" aria-hidden="true" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10 space-y-10 lg:space-y-12">
        {/* 2-Column Developer Hero */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Outcome-First Value Prop & CTAs */}
          <div className="lg:col-span-6 space-y-5 sm:space-y-6 text-center lg:text-left">
            <Link
              href="/docs/architecture"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-sky-500/30 bg-sky-500/10 backdrop-blur-md text-[11px] sm:text-xs font-medium text-sky-300 hover:border-sky-400/50 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Self-Hosted Communication Engine · Bun 1.4.5 · PG 18 · Go Gateway</span>
            </Link>

            <h1 className="text-3xl sm:text-5xl xl:text-6xl font-extrabold text-white tracking-tight font-display leading-[1.08]">
              One Self-Hosted API for Every Customer Message.{' '}
              <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                Own the Pipeline.
              </span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Send Email, SMS, WhatsApp, Push, and Chat with transactional{' '}
              <code className="text-sky-300 bg-sky-500/10 px-1.5 py-0.5 rounded text-xs sm:text-sm">202</code> outbox
              durability, AES-256-GCM PII encryption, automatic channel fallback, and zero per-message SaaS markup.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <Link href="/docs/quickstart" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="primary"
                  className="w-full sm:w-auto"
                  leftIcon={<Rocket className="w-4 h-4" aria-hidden="true" />}
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Quickstart Guide
                </Button>
              </Link>
              <Link href="/docs/examples" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="secondary"
                  className="w-full sm:w-auto"
                  leftIcon={<Code2 className="w-4 h-4 text-sky-400" aria-hidden="true" />}
                >
                  Browse 4-Lang Examples
                </Button>
              </Link>
              <a href="#playground" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto"
                  leftIcon={<Terminal className="w-4 h-4 text-cyan-400" aria-hidden="true" />}
                >
                  Interactive Playground
                </Button>
              </a>
            </div>
          </div>

          {/* Right: Interactive 5-Tab Code Terminal */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-800 bg-[#090d16]/95 backdrop-blur-xl shadow-2xl overflow-hidden">
              {/* Terminal Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 truncate ml-1">{currentTab.filename}</span>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    role="tablist"
                    aria-label="Quickstart examples"
                    className="flex items-center gap-1 overflow-x-auto"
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
                          className={`px-2 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap min-h-[28px] ${
                            selected
                              ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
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
                    onClick={handleCopy}
                    aria-label={`Copy ${currentTab.label} snippet`}
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-medium border border-slate-700/60 cursor-pointer shrink-0 min-h-[28px]"
                  >
                    {copied ? (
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
              <div role="tabpanel" className="p-3.5 sm:p-4 bg-[#060a12] overflow-x-auto touch-scroll min-h-[280px]">
                <CodeBlock code={currentTab.code} lang={currentTab.lang} />
              </div>

              {/* Footer Hint */}
              <div className="px-4 py-2 bg-slate-900/60 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span className="truncate">{currentTab.footerNote}</span>
                <span className="sr-only" aria-live="polite">
                  {copied ? `${currentTab.label} code copied to clipboard` : ''}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4-Metric Architectural Proof Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-left">
          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-sm space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono text-sky-400">HTTP 202</div>
            <div className="text-xs text-slate-200 font-medium">Transactional PG 18 Outbox</div>
            <div className="text-[11px] text-slate-400">1 Redis SET NX + 1 Postgres commit</div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-sm space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono text-purple-400">100 → 1</div>
            <div className="text-xs text-slate-200 font-medium">Go Recipient Gateway</div>
            <div className="text-[11px] text-slate-400">Batched userId lookup with Sonic + Fiber</div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-sm space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono flex items-center gap-1.5 text-emerald-400">
              <span>AES-256-GCM</span>
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            </div>
            <div className="text-xs text-slate-200 font-medium">Encrypted at Rest</div>
            <div className="text-[11px] text-slate-400">HKDF envelopes &amp; masked metadata</div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-sm space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono text-cyan-400">TS · Py · Go</div>
            <div className="text-xs text-slate-200 font-medium">Typed SDKs + OpenAPI</div>
            <div className="text-[11px] text-slate-400">Canonical wire contract + Scalar UI</div>
          </div>
        </div>
      </div>
    </section>
  );
}
