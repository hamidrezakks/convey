'use client';

import { ArrowUpRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  docHref?: { label: string; href: string };
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'pg-bullmq-vs-kafka',
    question: 'Why PostgreSQL 18 + BullMQ instead of Kafka?',
    answer:
      'A single PostgreSQL transaction commits both the encrypted message row and its transactional outbox entry before returning HTTP 202. A 16-shard SKIP LOCKED relay promotes near-term work (<= 30 minutes) to BullMQ on Redis/DragonflyDB while keeping long-term schedules in PostgreSQL—without running Kafka, ZooKeeper, or MongoDB.',
    docHref: { label: 'Read System Architecture', href: '/docs/architecture' },
  },
  {
    id: 'go-gateway-optional',
    question: 'Do I need to deploy the Go Recipient Gateway?',
    answer:
      'No—it is completely optional. Callers that already hold customer email addresses or phone numbers post directly to POST /v1/messages. Deploy the stateless Go gateway in front when backend callers only pass userId and need batched 100->1 customer lookup with zero gateway database or Redis state.',
    docHref: { label: 'Explore Go Gateway Docs', href: '/docs/gateway' },
  },
  {
    id: 'provider-readiness',
    question: 'Which providers are ready for real traffic today?',
    answer:
      'Resend and Twilio currently hold focused offline contract suites. Twenty incomplete native adapters remain gated off in code and cannot be enabled via credentials or registry overrides until vendor-specific evidence is recorded. Always qualify live sends against your own provider accounts and signed receipts.',
    docHref: { label: 'View Provider Readiness', href: '/docs/providers' },
  },
  {
    id: 'redis-loss-behavior',
    question: 'What happens if Redis / DragonflyDB restarts or flushes?',
    answer:
      'Accepted messages and transactional outbox records stay durable in PostgreSQL 18. However, queue-store loss invalidates retained 24-hour SET NX idempotency keys and in-flight BullMQ job state, so deployments should configure Redis persistence and documented outbox/replay recovery procedures.',
    docHref: { label: 'Review Deployment & Recovery', href: '/docs/deployment' },
  },
  {
    id: 'encrypted-pii-debugging',
    question: 'How do operators debug messages when PII is AES-256-GCM encrypted?',
    answer:
      'Recipient handles and content live inside _encryptedEnvelope, while masked identifiers (such as +1***2671) stay queryable outside the envelope and public APIs expose opaque msg_<ULID> IDs. Authorized platform operators can inspect trace waterfalls and run dryRun: true or live mutated DLQ replays with automatic re-encryption.',
    docHref: { label: 'See Operator Console Setup', href: '/docs/quickstart#start-the-operator-console' },
  },
  {
    id: 'prerelease-schema-policy',
    question: 'What is the pre-release schema and upgrade policy?',
    answer:
      'Before v1.0, schema updates edit the canonical per-table CREATE definitions rather than shipping upgrade patches or automatic table alterations. When a baseline or queue format changes during evaluation, provision fresh disposable database and queue namespaces; versioned forward migrations start at v1.',
    docHref: {
      label: 'Check Environment Configuration',
      href: '/docs/configuration#pre-release-schema-initialization',
    },
  },
];

export function FaqSection() {
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(['pg-bullmq-vs-kafka', 'provider-readiness']));

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <section id="faq" className="py-16 sm:py-24 bg-white border-b border-zinc-200/80 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
              Engineering FAQ
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
              Architecture, Tradeoffs &amp; Production Boundaries
            </h2>
            <p className="text-sm sm:text-base text-zinc-600">
              Straight answers to the questions platform engineers ask before deploying self-hosted messaging.
            </p>
          </div>
          <Link
            href="/docs/architecture"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 shrink-0"
          >
            <span>Read Full Technical Docs</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openIds.has(item.id);
            const panelId = `faq-panel-${item.id}`;
            const headingId = `faq-btn-${item.id}`;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border transition-colors ${
                  isOpen ? 'border-zinc-300 bg-[#f8f9fb]' : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <h3>
                  <button
                    id={headingId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-[15px] font-bold text-zinc-950 font-display leading-snug">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-zinc-950' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <section
                    id={panelId}
                    aria-labelledby={headingId}
                    className="px-5 pb-4 pt-0 space-y-2.5 text-xs sm:text-sm text-zinc-600 leading-relaxed"
                  >
                    <p>{item.answer}</p>
                    {item.docHref && (
                      <div>
                        <Link
                          href={item.docHref.href}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                        >
                          <span>{item.docHref.label}</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </section>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
