'use client';

import { Bell, Check, Copy, Globe, Mail, MessageSquare, Radio, Send, Sparkles, Terminal } from 'lucide-react';
import { useId, useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { copyToClipboard } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { CodeBlock } from '../ui/CodeBlock';

type ChannelType = 'sms' | 'email' | 'whatsapp' | 'slack' | 'push';
type LangType = 'typescript' | 'curl' | 'python' | 'go';
type ModeType = 'direct' | 'gateway';

interface ScenarioPreset {
  id: string;
  label: string;
  mode: ModeType;
  channel: ChannelType;
  priority: 'CRITICAL' | 'HIGH' | 'DEFAULT' | 'LOW';
  recipient: string;
  userId: string;
  subject: string;
  body: string;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'otp-login',
    label: 'OTP Login',
    mode: 'direct',
    channel: 'sms',
    priority: 'CRITICAL',
    recipient: '+14155552671',
    userId: 'customer-482',
    subject: 'Security Verification Code',
    body: 'Your Convey verification code is 849201. Valid for 10 minutes.',
  },
  {
    id: 'order-shipped',
    label: 'Order Shipped',
    mode: 'direct',
    channel: 'whatsapp',
    priority: 'HIGH',
    recipient: '+14155552671',
    userId: 'customer-482',
    subject: 'Order Shipped',
    body: 'Order #ORD-98421 has shipped and arrives Thursday.',
  },
  {
    id: 'deploy-alert',
    label: 'Deploy Alert',
    mode: 'direct',
    channel: 'slack',
    priority: 'HIGH',
    recipient: 'C0123456789',
    userId: 'ops-bot',
    subject: 'Production Alert',
    body: ':rotating_light: us-east-1 API latency stabilized at 18ms p95.',
  },
  {
    id: 'userid-fanout',
    label: 'User ID Fan-Out',
    mode: 'gateway',
    channel: 'email',
    priority: 'HIGH',
    recipient: 'alice@example.com',
    userId: 'alice',
    subject: 'Order #482 Confirmed',
    body: 'Hello Alice, your order #482 is confirmed and ready for dispatch.',
  },
];

const LANG_TO_CODE_LANGUAGE: Record<LangType, CodeLanguage> = {
  typescript: 'ts',
  curl: 'bash',
  python: 'py',
  go: 'go',
};

export function OmnichannelPlayground() {
  const uid = useId();
  const [activePreset, setActivePreset] = useState<string>('otp-login');
  const [mode, setMode] = useState<ModeType>('direct');
  const [channel, setChannel] = useState<ChannelType>('sms');
  const [lang, setLang] = useState<LangType>('typescript');
  const [recipient, setRecipient] = useState<string>('+14155552671');
  const [userId, setUserId] = useState<string>('customer-482');
  const [subject, setSubject] = useState<string>('Security Verification Code');
  const [body, setBody] = useState<string>('Your Convey verification code is 849201. Valid for 10 minutes.');
  const [priority, setPriority] = useState<string>('CRITICAL');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [simulatedResponse, setSimulatedResponse] = useState<{
    envelopeJson: string;
    traceparent: string;
    modeUsed: ModeType;
  } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const applyPreset = (preset: ScenarioPreset) => {
    setActivePreset(preset.id);
    setMode(preset.mode);
    setChannel(preset.channel);
    setPriority(preset.priority);
    setRecipient(preset.recipient);
    setUserId(preset.userId);
    setSubject(preset.subject);
    setBody(preset.body);
  };

  const handleChannelChange = (newChannel: ChannelType) => {
    setActivePreset('');
    setChannel(newChannel);
    if (newChannel === 'sms') {
      setRecipient('+14155552671');
      setBody('Your Convey verification code is 849201. Valid for 10 minutes.');
    } else if (newChannel === 'email') {
      setRecipient('alex.chen@enterprise.io');
      setSubject('Production Deployment Finished');
      setBody('Hello Alex, your latest cluster deployment to us-east-1 succeeded.');
    } else if (newChannel === 'whatsapp') {
      setRecipient('+14155552671');
      setBody('Your order #ORD-98421 has shipped!');
    } else if (newChannel === 'slack') {
      setRecipient('C0123456789');
      setBody(':rotating_light: Alert: High database connection pool utilization resolved.');
    } else if (newChannel === 'push') {
      setRecipient('fcm_token_9f8a3c1e2b4d5e6f');
      setSubject('Incoming Payment Received');
      setBody('You received $1,250.00 from Stripe Payments.');
    }
  };

  const getGeneratedCode = (): string => {
    const quoted = (value: string) => JSON.stringify(value);
    const priorityMap: Record<string, string> = {
      CRITICAL: 'critical',
      HIGH: 'transactional',
      DEFAULT: 'normal',
      LOW: 'marketing',
    };
    const recipients =
      channel === 'email'
        ? { email: recipient }
        : channel === 'sms'
          ? { phone: recipient }
          : channel === 'whatsapp'
            ? { whatsapp: recipient }
            : channel === 'slack'
              ? { slack: { channelId: recipient } }
              : { fcmTokens: [recipient] };

    const content =
      channel === 'email' ? { subject, text: body } : channel === 'push' ? { title: subject, body } : { text: body };

    const wireChannel = channel === 'push' ? 'fcm' : channel;
    const basePayload: Record<string, unknown> = {
      idempotencyKey: 'example-dispatch-482',
      userId,
      team: 'orders',
      category: 'transactional',
      country: 'US',
      priority: priorityMap[priority],
      ...(mode === 'direct' ? { recipients } : {}),
      channels: [{ channel: wireChannel, content }],
    };

    const targetUrl = mode === 'gateway' ? '$GATEWAY_URL/v1/messages' : 'http://localhost:3000/v1/messages';
    const baseUrlExpr =
      mode === 'gateway' ? "process.env.GATEWAY_URL ?? 'http://localhost:8080'" : "'http://localhost:3000'";

    if (lang === 'curl') {
      const shellJson = JSON.stringify(basePayload, null, 2).replace(/'/g, "'\\''");
      const comment =
        mode === 'gateway'
          ? '# Go Gateway resolves missing recipients from your customer service by userId.'
          : '# Direct Hono API: team must match the authenticated key.';
      return `${comment}
curl -X POST ${targetUrl} \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${shellJson}'`;
    }

    if (lang === 'typescript') {
      if (mode === 'gateway') {
        return `// Send by userId through the Go Recipient Gateway (no recipient address needed)
const response = await fetch(\`\${process.env.GATEWAY_URL ?? 'http://localhost:8080'}/v1/messages\`, {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(${JSON.stringify(basePayload, null, 2)}),
});

const accepted = await response.json();
console.log(accepted.messageId, accepted.state);`;
      }

      return `import { Channel, Convey, MessagePriority } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: ${baseUrlExpr},
  teamId: 'orders',
});

const response = await convey.messages.send({
  channel: Channel.${channel === 'push' ? 'PUSH' : channel.toUpperCase()},
  recipient: ${quoted(recipient)},
  userId: ${quoted(userId)},
  priority: MessagePriority.${priority},
  idempotencyKey: 'example-dispatch-482',
  content: {
    ${channel === 'email' || channel === 'push' ? `subject: ${quoted(subject)},\n    ` : ''}body: ${quoted(body)},
  },
});

console.log(response.messageId, response.state);`;
    }

    if (lang === 'python') {
      if (mode === 'gateway') {
        return `import os, requests

res = requests.post(
    f"{os.environ.get('GATEWAY_URL', 'http://localhost:8080')}/v1/messages",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json=${JSON.stringify(basePayload, null, 4)},
    timeout=15,
)
print(res.status_code, res.json())`;
      }

      return `import os
from convey import Convey, Channel, MessagePriority

client = Convey(
    api_key=os.environ["CONVEY_API_KEY"],
    base_url="http://localhost:3000",
    team_id="orders",
)

response = client.messages.send(
    channel=Channel.${channel.toUpperCase()},
    recipient=${quoted(recipient)},
    user_id=${quoted(userId)},
    priority=MessagePriority.${priority},
    idempotency_key="example-dispatch-482",
    content={
        ${channel === 'email' || channel === 'push' ? `"subject": ${quoted(subject)},\n        ` : ''}"body": ${quoted(body)},
    },
)

print(response.message_id, response.state)`;
    }

    const goChannels = { sms: 'SMS', email: 'Email', whatsapp: 'WhatsApp', slack: 'Slack', push: 'Push' };
    const goPriorities: Record<string, string> = {
      CRITICAL: 'Critical',
      HIGH: 'High',
      DEFAULT: 'Default',
      LOW: 'Low',
    };

    return `package main

import (
    "context"
    "fmt"
    "os"
    convey "github.com/hamidrezakks/convey/packages/sdk-go"
)

func main() {
    client := convey.NewClient(os.Getenv("CONVEY_API_KEY"),
        convey.WithBaseURL("${mode === 'gateway' ? 'http://localhost:8080' : 'http://localhost:3000'}"),
        convey.WithTeamID("orders"),
    )
    res, err := client.Messages.Send(context.Background(), convey.SendMessageRequest{
        Channel:        convey.Channel${goChannels[channel]},
        ${mode === 'direct' ? `Recipient:      ${quoted(recipient)},\n        ` : ''}UserID:         ${quoted(userId)},
        Priority:       convey.Priority${goPriorities[priority]},
        IdempotencyKey: "example-dispatch-482",
        Content: &convey.MessageContent{
            ${channel === 'email' || channel === 'push' ? `Subject: ${quoted(subject)},\n            ` : ''}Body: ${quoted(body)},
        },
    })
    if err != nil { panic(err) }
    fmt.Println(res.MessageID, res.State)
}`;
  };

  const handleSendTest = () => {
    setIsSending(true);
    setTimeout(() => {
      setSimulatedResponse({
        envelopeJson: JSON.stringify(
          {
            messageId: 'msg_01ARZ3NDEKTSV4RRFFQ69G5FAV',
            state: 'accepted',
            createdAt: '2026-10-10T09:00:00.000Z',
          },
          null,
          2,
        ),
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
        modeUsed: mode,
      });
      setIsSending(false);
    }, 250);
  };

  const handleCopyCode = async () => {
    const success = await copyToClipboard(getGeneratedCode());
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section id="playground" className="py-16 sm:py-20 bg-[#070b12] scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Section Title */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Interactive Payload Builder</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Build Direct or Gateway Requests
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Pick a preset or customize parameters to generate copy-paste snippets across TypeScript, Python, Go, and
            cURL. Browser preview only — no network call is sent.
          </p>
        </div>

        {/* One-Click Scenario Presets */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 mr-1">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>Presets:</span>
          </span>
          {SCENARIO_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer min-h-[34px] ${
                  isSelected
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 font-semibold'
                    : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Mode + Channel Selector Row */}
        <div className="flex flex-col md:flex-row items-center justify-center gap-3">
          {/* Direct vs Go Gateway Toggle */}
          <div
            role="tablist"
            aria-label="Dispatch mode"
            className="flex items-center p-1 rounded-xl bg-slate-900/90 border border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'direct'}
              onClick={() => {
                setActivePreset('');
                setMode('direct');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[34px] ${
                mode === 'direct' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Direct API</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'gateway'}
              onClick={() => {
                setActivePreset('');
                setMode('gateway');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[34px] ${
                mode === 'gateway' ? 'bg-purple-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Go Gateway (userId)</span>
            </button>
          </div>

          {/* Channel Selector */}
          <div
            role="tablist"
            aria-label="Message channel"
            className="flex flex-wrap items-center justify-center gap-1.5"
          >
            {[
              { id: 'sms', label: 'SMS', icon: MessageSquare, badge: 'Twilio' },
              { id: 'email', label: 'Email', icon: Mail, badge: 'Resend / SES' },
              { id: 'whatsapp', label: 'WhatsApp', icon: Radio, badge: 'Meta Cloud' },
              { id: 'slack', label: 'Slack', icon: MessageSquare, badge: 'Channel' },
              { id: 'push', label: 'Push', icon: Bell, badge: 'FCM' },
            ].map((c) => {
              const isActive = channel === c.id;
              const Icon = c.icon;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleChannelChange(c.id as ChannelType)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer min-h-[38px] ${
                    isActive
                      ? 'bg-sky-500/15 text-sky-300 border-sky-500/50'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{c.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded hidden sm:inline-block ${
                      isActive ? 'bg-sky-500/20 text-sky-200' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {c.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Column Playground Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 rounded-2xl border border-slate-800 bg-[#090d16] p-4 sm:p-8 shadow-2xl glass-panel">
          {/* Left: Form Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">
                Request Parameters
              </span>
              <Badge variant={mode === 'gateway' ? 'purple' : 'success'} size="sm">
                {mode === 'gateway' ? 'Gateway Lookup' : 'Direct Wire'}
              </Badge>
            </div>

            {mode === 'gateway' ? (
              <div className="space-y-1.5">
                <label htmlFor={`${uid}-userid`} className="block text-xs font-medium text-slate-300">
                  Customer User ID (resolved by Go Gateway)
                </label>
                <input
                  id={`${uid}-userid`}
                  type="text"
                  value={userId}
                  onChange={(e) => {
                    setActivePreset('');
                    setUserId(e.target.value);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors min-h-[40px]"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor={`${uid}-recipient`} className="block text-xs font-medium text-slate-300">
                  Recipient (
                  {channel === 'email'
                    ? 'Email Address'
                    : channel === 'push'
                      ? 'FCM Device Token'
                      : channel === 'slack'
                        ? 'Channel ID'
                        : 'E.164 Phone'}
                  )
                </label>
                <input
                  id={`${uid}-recipient`}
                  type="text"
                  value={recipient}
                  onChange={(e) => {
                    setActivePreset('');
                    setRecipient(e.target.value);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors min-h-[40px]"
                />
              </div>
            )}

            {(channel === 'email' || channel === 'push') && (
              <div className="space-y-1.5">
                <label htmlFor={`${uid}-subject`} className="block text-xs font-medium text-slate-300">
                  Subject / Title
                </label>
                <input
                  id={`${uid}-subject`}
                  type="text"
                  value={subject}
                  onChange={(e) => {
                    setActivePreset('');
                    setSubject(e.target.value);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors min-h-[40px]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor={`${uid}-body`} className="block text-xs font-medium text-slate-300">
                Message Content
              </label>
              <textarea
                id={`${uid}-body`}
                rows={3}
                value={body}
                onChange={(e) => {
                  setActivePreset('');
                  setBody(e.target.value);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors resize-none leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor={`${uid}-priority`} className="block text-xs font-medium text-slate-300">
                  Priority
                </label>
                <select
                  id={`${uid}-priority`}
                  value={priority}
                  onChange={(e) => {
                    setActivePreset('');
                    setPriority(e.target.value);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors min-h-[40px] cursor-pointer"
                >
                  <option value="CRITICAL">CRITICAL (OTP)</option>
                  <option value="HIGH">HIGH (Transactional)</option>
                  <option value="DEFAULT">DEFAULT (Normal)</option>
                  <option value="LOW">LOW (Marketing)</option>
                </select>
              </div>

              {mode === 'direct' && (
                <div className="space-y-1.5">
                  <label htmlFor={`${uid}-direct-userid`} className="block text-xs font-medium text-slate-300">
                    User ID (correlation)
                  </label>
                  <input
                    id={`${uid}-direct-userid`}
                    type="text"
                    value={userId}
                    onChange={(e) => {
                      setActivePreset('');
                      setUserId(e.target.value);
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-200 focus:border-sky-500 transition-colors min-h-[40px]"
                  />
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
              className="w-full mt-2 min-h-[44px]"
              onClick={handleSendTest}
              disabled={isSending}
            >
              {isSending ? 'Simulating...' : 'Preview 202 Response (Local Demo)'}
            </Button>
          </div>

          {/* Right: Code Generator & Response */}
          <div className="lg:col-span-7 flex flex-col space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div
                role="tablist"
                aria-label="SDK language"
                className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 overflow-x-auto touch-scroll max-w-full"
              >
                {(
                  [
                    { id: 'typescript', label: 'TypeScript' },
                    { id: 'curl', label: 'cURL' },
                    { id: 'python', label: 'Python' },
                    { id: 'go', label: 'Go' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="tab"
                    aria-selected={lang === l.id}
                    onClick={() => setLang(l.id)}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[32px] ${
                      lang === l.id
                        ? 'bg-sky-500/20 text-sky-400 font-semibold border border-sky-500/30'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                aria-label={`Copy ${lang} snippet`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all text-xs font-medium cursor-pointer border border-slate-700/60 active:scale-95 shrink-0 min-h-[36px]"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-400 font-semibold">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <div
              role="tabpanel"
              className="rounded-xl border border-slate-800 bg-[#070b12] p-3.5 sm:p-4 flex-1 overflow-x-auto touch-scroll shadow-inner max-h-[380px] lg:max-h-none"
            >
              <CodeBlock code={getGeneratedCode()} lang={LANG_TO_CODE_LANGUAGE[lang]} />
            </div>

            <div aria-live="polite">
              {simulatedResponse && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold font-mono">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      SIMULATED HTTP 202 ACCEPTED
                    </div>
                    <span className="font-mono text-slate-300 text-[11px]">
                      {simulatedResponse.modeUsed === 'gateway'
                        ? 'Gateway userId lookup -> Hono + PG 18 Outbox'
                        : 'SET NX idempotency -> AES-256-GCM + PG 18 Outbox'}
                    </span>
                  </div>
                  <CodeBlock code={simulatedResponse.envelopeJson} lang="json" />
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    <span className="text-slate-500">traceparent:</span> {simulatedResponse.traceparent}
                  </div>
                </div>
              )}
              <span className="sr-only">{copied ? `${lang} snippet copied to clipboard` : ''}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
