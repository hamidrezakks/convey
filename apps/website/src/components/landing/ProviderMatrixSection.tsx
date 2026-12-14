'use client';

import { ArrowUpRight, Lock, Radio, Search } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Badge } from '../ui/Badge';

interface ProviderItem {
  id: string;
  name: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'push' | 'chat';
  authType: string;
  capabilities: string[];
  tier: 'Contract-tested' | 'Catalog';
}

const featuredProviders: ProviderItem[] = [
  // Email
  {
    id: 'resend',
    name: 'Resend',
    channel: 'email',
    authType: 'API Key',
    capabilities: ['REST API', 'Focused offline contract suite'],
    tier: 'Contract-tested',
  },
  {
    id: 'ses',
    name: 'AWS SES v2',
    channel: 'email',
    authType: 'IAM SigV4',
    capabilities: ['SES v2 API', 'HTML / Text / Templates'],
    tier: 'Catalog',
  },
  {
    id: 'sendgrid',
    name: 'Twilio SendGrid',
    channel: 'email',
    authType: 'Bearer Token',
    capabilities: ['v3 Mail Send', 'DLR webhooks'],
    tier: 'Catalog',
  },
  {
    id: 'postmark',
    name: 'Postmark',
    channel: 'email',
    authType: 'Server Token',
    capabilities: ['Transactional stream', 'Templates'],
    tier: 'Catalog',
  },
  {
    id: 'mailgun',
    name: 'Mailgun',
    channel: 'email',
    authType: 'Basic Auth',
    capabilities: ['Domain messages', 'EU / US regions'],
    tier: 'Catalog',
  },
  // SMS
  {
    id: 'twilio',
    name: 'Twilio SMS',
    channel: 'sms',
    authType: 'Basic SID / Token',
    capabilities: ['Programmable SMS', 'Focused offline contract suite'],
    tier: 'Contract-tested',
  },
  {
    id: 'nexmo',
    name: 'Vonage (Nexmo)',
    channel: 'sms',
    authType: 'API Key / Secret',
    capabilities: ['SMS REST', 'DLR callbacks'],
    tier: 'Catalog',
  },
  {
    id: 'plivo',
    name: 'Plivo SMS',
    channel: 'sms',
    authType: 'Auth ID / Token',
    capabilities: ['Messaging v1', 'E.164 dispatch'],
    tier: 'Catalog',
  },
  {
    id: 'messagebird',
    name: 'MessageBird (Bird)',
    channel: 'sms',
    authType: 'Access Key',
    capabilities: ['Messages API', 'Originator config'],
    tier: 'Catalog',
  },
  {
    id: 'infobip',
    name: 'Infobip',
    channel: 'sms',
    authType: 'API Key',
    capabilities: ['OMNI / SMS API', 'Custom base URL'],
    tier: 'Catalog',
  },
  // WhatsApp
  {
    id: 'whatsapp-business',
    name: 'Meta WhatsApp Cloud API',
    channel: 'whatsapp',
    authType: 'Graph API Bearer',
    capabilities: ['Templates + media', 'Optional 24h session opt.'],
    tier: 'Catalog',
  },
  {
    id: 'twilio-whatsapp',
    name: 'Twilio WhatsApp',
    channel: 'whatsapp',
    authType: 'Basic SID / Token',
    capabilities: ['WhatsApp sender', 'Template variables'],
    tier: 'Catalog',
  },
  // Push
  {
    id: 'fcm',
    name: 'Firebase Cloud Messaging (FCM v1)',
    channel: 'push',
    authType: 'Google Service Account',
    capabilities: ['HTTP v1 API', 'Multi-token + data payload'],
    tier: 'Catalog',
  },
  {
    id: 'apns',
    name: 'Apple APNs',
    channel: 'push',
    authType: 'JWT Token (P8)',
    capabilities: ['HTTP/2 provider API', 'Badge, sound & data'],
    tier: 'Catalog',
  },
  {
    id: 'one-signal',
    name: 'OneSignal',
    channel: 'push',
    authType: 'REST API Key',
    capabilities: ['App notifications', 'Targeted push'],
    tier: 'Catalog',
  },
  // Chat
  {
    id: 'slack',
    name: 'Slack',
    channel: 'chat',
    authType: 'OAuth2 Bot Token',
    capabilities: ['chat.postMessage', 'Block Kit + channelId'],
    tier: 'Catalog',
  },
  {
    id: 'discord',
    name: 'Discord Webhooks',
    channel: 'chat',
    authType: 'Webhook Token',
    capabilities: ['Webhook execution', 'Embeds & text'],
    tier: 'Catalog',
  },
  {
    id: 'telegram',
    name: 'Telegram Bot API',
    channel: 'chat',
    authType: 'Bot Token',
    capabilities: ['sendMessage', 'HTML / Markdown parseMode'],
    tier: 'Catalog',
  },
];

export function ProviderMatrixSection() {
  const searchId = useId();
  const [activeChannel, setActiveChannel] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filtered = featuredProviders.filter((p) => {
    const q = searchQuery.toLowerCase();
    const matchesChannel = activeChannel === 'all' || p.channel === activeChannel;
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.capabilities.some((c) => c.toLowerCase().includes(q)) ||
      p.authType.toLowerCase().includes(q);
    return matchesChannel && matchesSearch;
  });

  return (
    <section id="providers" className="py-16 sm:py-20 bg-[#070b12] scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Readiness-Gated Adapter Registry</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Multi-Provider Routing with Strict Certification Gates
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Encrypted per-team credentials with explicit safety gating: Resend and Twilio hold focused offline contract
            suites, while 20 incomplete native adapters stay safely disabled until verified.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
          <div
            role="tablist"
            aria-label="Filter providers by channel"
            className="flex flex-wrap items-center gap-1 sm:gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800"
          >
            {[
              { id: 'all', label: 'All' },
              { id: 'email', label: 'Email' },
              { id: 'sms', label: 'SMS' },
              { id: 'whatsapp', label: 'WhatsApp' },
              { id: 'push', label: 'Push' },
              { id: 'chat', label: 'Chat' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeChannel === tab.id}
                onClick={() => setActiveChannel(tab.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer min-h-[32px] ${
                  activeChannel === tab.id
                    ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <label htmlFor={searchId} className="sr-only">
              Filter providers by name, capability, or auth type
            </label>
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id={searchId}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter providers..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 sm:py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500 min-h-[38px]"
            />
          </div>
        </div>

        {/* Providers Grid */}
        {filtered.length === 0 ? (
          <div className="p-8 rounded-2xl border border-slate-800 bg-[#090d16] text-center text-xs sm:text-sm text-slate-400">
            No adapters match &ldquo;{searchQuery}&rdquo;.{' '}
            <button
              type="button"
              onClick={() => {
                setActiveChannel('all');
                setSearchQuery('');
              }}
              className="text-sky-400 hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {filtered.map((provider) => (
              <div
                key={provider.id}
                className="p-4 sm:p-5 rounded-2xl border border-slate-800/80 bg-[#090d16]/80 hover:bg-[#0e1626]/90 hover:border-slate-700 transition-all space-y-3 shadow-md group glass-panel-hover"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="font-semibold text-sm text-slate-100 group-hover:text-sky-300 transition-colors">
                      {provider.name}
                    </div>
                    <Badge variant="outline" size="sm" className="text-[10px] font-mono capitalize">
                      {provider.channel}
                    </Badge>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${
                      provider.tier === 'Contract-tested'
                        ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                        : 'text-sky-300 bg-sky-500/10 border-sky-500/20'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        provider.tier === 'Contract-tested' ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                    />
                    <span>{provider.tier}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {provider.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="text-[10px] bg-slate-900 text-slate-300 px-2 py-0.5 rounded-md border border-slate-800"
                    >
                      {cap}
                    </span>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span className="flex items-center gap-1.5 truncate">
                    <Lock className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                    <span className="truncate">{provider.authType}</span>
                  </span>
                  <span className="text-slate-500 shrink-0">{provider.id}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-center">
          <Link
            href="/docs/providers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
          >
            <span>See full provider catalog, registration payloads & certification gates</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
