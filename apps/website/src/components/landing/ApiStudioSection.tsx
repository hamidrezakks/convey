'use client';

import {
  Activity,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Copy,
  Flame,
  Globe,
  Mail,
  MessageSquare,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useId, useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { copyToClipboard } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { CodeBlock } from '../ui/CodeBlock';

type StudioMode = 'recipes' | 'builder';
type LangKey = 'ts' | 'py' | 'go' | 'curl';
type ChannelType = 'sms' | 'email' | 'whatsapp' | 'slack' | 'push';
type DispatchMode = 'direct' | 'gateway';

interface Recipe {
  id: string;
  title: string;
  shortTitle: string;
  endpoint: string;
  docHref: string;
  icon: React.ElementType;
  contractNote: string;
  description: string;
  languages: Record<LangKey, string>;
  expectedStatus: string;
  expectedBody: string;
}

const LANG_TO_CODE: Record<LangKey, CodeLanguage> = {
  ts: 'ts',
  py: 'py',
  go: 'go',
  curl: 'bash',
};

const RECIPES: Recipe[] = [
  {
    id: 'otp-idempotency',
    title: 'Idempotent Critical OTP',
    shortTitle: 'OTP Idempotency',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/examples#idempotent-critical-otp',
    icon: ShieldAlert,
    contractNote: 'Owner-token guarded SET NX replays matching retries for 24h; mismatches return 409.',
    description: 'Submit a critical SMS challenge with a deterministic idempotencyKey.',
    languages: {
      ts: `import { Channel, Convey, MessagePriority } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'orders',
});

const accepted = await convey.messages.send({
  channel: Channel.SMS,
  recipient: '+14155552671',
  userId: 'customer-482',
  priority: MessagePriority.CRITICAL,
  category: 'SECURITY',
  idempotencyKey: 'otp-challenge-482',
  content: { body: 'Your verification code is 849201.' },
});

console.log(accepted.messageId, accepted.state);`,
      py: `import os
from convey import Channel, Convey, MessagePriority

client = Convey(
    api_key=os.environ["CONVEY_API_KEY"],
    base_url=os.environ.get("CONVEY_BASE_URL", "http://localhost:3000"),
    team_id="orders",
)

accepted = client.messages.send(
    channel=Channel.SMS,
    recipient="+14155552671",
    user_id="customer-482",
    priority=MessagePriority.CRITICAL,
    category="SECURITY",
    idempotency_key="otp-challenge-482",
    content={"body": "Your verification code is 849201."},
)
print(accepted.message_id, accepted.state)`,
      go: `package main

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
		UserID:         "customer-482",
		Priority:       convey.PriorityCritical,
		Category:       "SECURITY",
		IdempotencyKey: "otp-challenge-482",
		Content:        &convey.MessageContent{Body: "Your verification code is 849201."},
	})
	if err != nil {
		panic(err)
	}
	fmt.Println(res.MessageID, res.State)
}`,
      curl: `curl -X POST http://localhost:3000/v1/messages \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "idempotencyKey": "otp-challenge-482",
    "userId": "customer-482",
    "team": "orders",
    "category": "SECURITY",
    "country": "US",
    "priority": "critical",
    "recipients": { "phone": "+14155552671" },
    "channels": [{ "channel": "sms", "content": { "text": "Your verification code is 849201." } }]
  }'`,
    },
    expectedStatus: '202 ACCEPTED',
    expectedBody:
      '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FAV",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
  },
  {
    id: 'gateway-userid',
    title: 'Send by userId (Go Gateway)',
    shortTitle: 'Go Gateway',
    endpoint: 'POST $GATEWAY_URL/v1/messages',
    docHref: '/docs/gateway',
    icon: Globe,
    contractNote: 'Batches up to 100 unique users per customer API call; no DB or Redis required.',
    description: 'Omit recipient addresses and let the Go Gateway resolve userId in batched lookups.',
    languages: {
      ts: `const res = await fetch(\`\${process.env.GATEWAY_URL}/v1/messages\`, {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    userId: 'alice',
    idempotencyKey: 'order-482-email-v1',
    category: 'transactional',
    country: 'US',
    channels: [
      { channel: 'email', content: { subject: 'Confirmed', text: 'Order #482 ready.' } },
      { channel: 'sms', content: { text: 'Order #482 ready.' } },
    ],
  }),
});
console.log(res.status, await res.json());`,
      py: `import os, requests

res = requests.post(
    f"{os.environ['GATEWAY_URL']}/v1/messages",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "userId": "alice",
        "idempotencyKey": "order-482-email-v1",
        "category": "transactional",
        "country": "US",
        "channels": [
            {"channel": "email", "content": {"subject": "Confirmed", "text": "Order #482 ready."}},
            {"channel": "sms", "content": {"text": "Order #482 ready."}},
        ],
    },
    timeout=15,
)
print(res.status_code, res.json())`,
      go: `package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"os"
)

func main() {
	body := []byte(\`{"userId":"alice","idempotencyKey":"order-482-email-v1","category":"transactional","country":"US","channels":[{"channel":"email","content":{"subject":"Confirmed","text":"Order #482 ready."}},{"channel":"sms","content":{"text":"Order #482 ready."}}]}\`)
	req, _ := http.NewRequest("POST", os.Getenv("GATEWAY_URL")+"/v1/messages", bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("CONVEY_API_KEY"))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)
	fmt.Println(resp.StatusCode, string(out))
}`,
      curl: `curl -X POST "$GATEWAY_URL/v1/messages" \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "userId": "alice",
    "idempotencyKey": "order-482-email-v1",
    "category": "transactional",
    "country": "US",
    "channels": [
      { "channel": "email", "content": { "subject": "Confirmed", "text": "Order #482 ready." } },
      { "channel": "sms",   "content": { "text": "Order #482 ready." } }
    ]
  }'`,
    },
    expectedStatus: '202 ACCEPTED',
    expectedBody:
      '{\n  "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
  },
  {
    id: 'channel-fallback',
    title: 'WhatsApp -> SMS Fallback',
    shortTitle: 'Channel Fallback',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/cookbook#whatsapp-to-sms-fallback',
    icon: Zap,
    contractNote: 'Worker triggers fallback.rules when the primary channel reaches permanent failure.',
    description: 'Attempt WhatsApp first, then automatically dispatch SMS if WhatsApp fails permanently.',
    languages: {
      ts: `import { Convey } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'orders',
});

await convey.messages.send({
  idempotencyKey: 'order-482-fallback',
  userId: 'customer-482',
  team: 'orders',
  category: 'transactional',
  country: 'US',
  recipients: { whatsapp: '+14155552671', phone: '+14155552671' },
  channels: [{
    channel: 'whatsapp',
    content: { template: 'order_confirmed', language: 'en', variables: { orderId: '482' } },
  }],
  fallback: {
    rules: [{
      when: { channel: 'whatsapp', event: 'failed' },
      send: [{ channel: 'sms', content: { text: 'Order 482 confirmed.' } }],
    }],
  },
});`,
      py: `import os, requests

res = requests.post(
    f"{os.environ.get('CONVEY_BASE_URL', 'http://localhost:3000')}/v1/messages",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "idempotencyKey": "order-482-fallback",
        "userId": "customer-482",
        "team": "orders",
        "category": "transactional",
        "country": "US",
        "recipients": {"whatsapp": "+14155552671", "phone": "+14155552671"},
        "channels": [{
            "channel": "whatsapp",
            "content": {"template": "order_confirmed", "language": "en", "variables": {"orderId": "482"}},
        }],
        "fallback": {
            "rules": [{
                "when": {"channel": "whatsapp", "event": "failed"},
                "send": [{"channel": "sms", "content": {"text": "Order 482 confirmed."}}],
            }]
        },
    },
    timeout=15,
)
print(res.json())`,
      go: `package main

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
		IdempotencyKey: "order-482-fallback",
		UserID:         "customer-482",
		Team:           "orders",
		Category:       "transactional",
		Country:        "US",
		Recipients:     map[string]interface{}{"whatsapp": "+14155552671", "phone": "+14155552671"},
		Channels: []interface{}{
			map[string]interface{}{"channel": "whatsapp", "content": map[string]interface{}{"template": "order_confirmed", "language": "en", "variables": map[string]string{"orderId": "482"}}},
		},
		Fallback: map[string]interface{}{
			"rules": []interface{}{
				map[string]interface{}{
					"when": map[string]string{"channel": "whatsapp", "event": "failed"},
					"send": []interface{}{map[string]interface{}{"channel": "sms", "content": map[string]string{"text": "Order 482 confirmed."}}},
				},
			},
		},
	})
	if err != nil {
		panic(err)
	}
	fmt.Println(res.MessageID, res.State)
}`,
      curl: `curl -X POST http://localhost:3000/v1/messages \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "idempotencyKey": "order-482-fallback",
    "userId": "customer-482",
    "team": "orders",
    "category": "transactional",
    "country": "US",
    "recipients": { "whatsapp": "+14155552671", "phone": "+14155552671" },
    "channels": [{ "channel": "whatsapp", "content": { "template": "order_confirmed", "language": "en", "variables": { "orderId": "482" } } }],
    "fallback": {
      "rules": [{
        "when": { "channel": "whatsapp", "event": "failed" },
        "send": [{ "channel": "sms", "content": { "text": "Order 482 confirmed." } }]
      }]
    }
  }'`,
    },
    expectedStatus: '202 ACCEPTED',
    expectedBody:
      '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FAV",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
  },
  {
    id: 'scheduled-message',
    title: 'Scheduled & Expiring Message',
    shortTitle: 'Scheduling',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/cookbook#scheduled-and-expiring-messages',
    icon: CalendarClock,
    contractNote: '<=30m due enters BullMQ directly; >30m stays in PostgreSQL 18 until promoted.',
    description: 'Schedule future reminders with expiresAt so late deliveries skip cleanly.',
    languages: {
      ts: `import { Channel, Convey, MessagePriority } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'orders',
});

const scheduled = await convey.messages.send({
  channel: Channel.EMAIL,
  recipient: 'customer@example.com',
  userId: 'customer-482',
  priority: MessagePriority.HIGH,
  idempotencyKey: 'renewal-reminder-482',
  scheduledAt: '2027-01-10T09:00:00.000Z',
  content: { subject: 'Renewal tomorrow', body: 'Your subscription renews in 24 hours.' },
});`,
      py: `import os, requests

res = requests.post(
    f"{os.environ.get('CONVEY_BASE_URL', 'http://localhost:3000')}/v1/messages",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "idempotencyKey": "renewal-reminder-482",
        "userId": "customer-482",
        "team": "orders",
        "category": "transactional",
        "country": "US",
        "scheduledAt": "2027-01-10T09:00:00.000Z",
        "expiresAt": "2027-01-10T10:00:00.000Z",
        "recipients": {"email": "customer@example.com"},
        "channels": [{"channel": "email", "content": {"subject": "Renewal tomorrow", "text": "Your subscription renews in 24 hours."}}],
    },
    timeout=15,
)
print(res.json())`,
      go: `package main

import (
	"context"
	"fmt"
	"os"
	"time"

	convey "github.com/hamidrezakks/convey/packages/sdk-go"
)

func main() {
	sendAt := time.Date(2027, 1, 10, 9, 0, 0, 0, time.UTC)
	client := convey.NewClient(os.Getenv("CONVEY_API_KEY"),
		convey.WithBaseURL("http://localhost:3000"),
		convey.WithTeamID("orders"),
	)
	res, err := client.Messages.Send(context.Background(), convey.SendMessageRequest{
		Channel:        convey.ChannelEmail,
		Recipient:      "customer@example.com",
		UserID:         "customer-482",
		Priority:       convey.PriorityHigh,
		IdempotencyKey: "renewal-reminder-482",
		ScheduledAt:    &sendAt,
		Content:        &convey.MessageContent{Subject: "Renewal tomorrow", Body: "Your subscription renews in 24 hours."},
	})
	if err != nil {
		panic(err)
	}
	fmt.Println(res.MessageID, res.State)
}`,
      curl: `curl -X POST http://localhost:3000/v1/messages \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "idempotencyKey": "renewal-reminder-482",
    "userId": "customer-482",
    "team": "orders",
    "category": "transactional",
    "country": "US",
    "scheduledAt": "2027-01-10T09:00:00.000Z",
    "expiresAt": "2027-01-10T10:00:00.000Z",
    "recipients": { "email": "customer@example.com" },
    "channels": [{ "channel": "email", "content": { "subject": "Renewal tomorrow", "text": "Your subscription renews in 24 hours." } }]
  }'`,
    },
    expectedStatus: '202 ACCEPTED',
    expectedBody:
      '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FBW",\n  "state": "scheduled",\n  "scheduledAt": "2027-01-10T09:00:00.000Z"\n}',
  },
  {
    id: 'bulk-dispatch',
    title: 'Bulk Dispatch (Up to 500)',
    shortTitle: 'Bulk Dispatch',
    endpoint: 'POST /v1/messages/bulk',
    docHref: '/docs/examples#bulk-dispatch',
    icon: Flame,
    contractNote: 'Inspect per-item statusCode and body in items[]; each item keeps its own idempotencyKey.',
    description: 'Submit up to 500 messages in a single bulk call with isolated per-item results.',
    languages: {
      ts: `const res = await fetch(\`\${process.env.CONVEY_BASE_URL ?? 'http://localhost:3000'}/v1/messages/bulk\`, {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    messages: [
      {
        idempotencyKey: 'digest-2026-10-one',
        userId: 'user-1',
        team: 'orders',
        category: 'marketing',
        country: 'US',
        priority: 'marketing',
        recipients: { email: 'one@example.test' },
        channels: [{ channel: 'email', content: { subject: 'Weekly Summary', text: 'Your report is ready.' } }],
      },
    ],
  }),
});
console.log(await res.json());`,
      py: `import os, requests

res = requests.post(
    f"{os.environ.get('CONVEY_BASE_URL', 'http://localhost:3000')}/v1/messages/bulk",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "messages": [{
            "idempotencyKey": "digest-2026-10-one",
            "userId": "user-1",
            "team": "orders",
            "category": "marketing",
            "country": "US",
            "priority": "marketing",
            "recipients": {"email": "one@example.test"},
            "channels": [{"channel": "email", "content": {"subject": "Weekly Summary", "text": "Your report is ready."}}],
        }]
    },
    timeout=15,
)
print(res.json())`,
      go: `package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"os"
)

func main() {
	payload := []byte(\`{"messages":[{"idempotencyKey":"digest-2026-10-one","userId":"user-1","team":"orders","category":"marketing","country":"US","priority":"marketing","recipients":{"email":"one@example.test"},"channels":[{"channel":"email","content":{"subject":"Weekly Summary","text":"Your report is ready."}}]}]}\`)
	req, _ := http.NewRequest("POST", "http://localhost:3000/v1/messages/bulk", bytes.NewReader(payload))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("CONVEY_API_KEY"))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)
	fmt.Println(resp.StatusCode, string(out))
}`,
      curl: `curl -X POST http://localhost:3000/v1/messages/bulk \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "messages": [{
      "idempotencyKey": "digest-2026-10-one",
      "userId": "user-1",
      "team": "orders",
      "category": "marketing",
      "country": "US",
      "priority": "marketing",
      "recipients": { "email": "one@example.test" },
      "channels": [{ "channel": "email", "content": { "subject": "Summary", "text": "Ready." } }]
    }]
  }'`,
    },
    expectedStatus: '202 ACCEPTED',
    expectedBody:
      '{\n  "total": 1,\n  "items": [{ "index": 0, "statusCode": 202, "body": { "messageId": "msg_01...FAV", "state": "accepted" } }]\n}',
  },
  {
    id: 'dlq-replay',
    title: 'DLQ Mutated Replay & Dry-Run',
    shortTitle: 'DLQ Replay',
    endpoint: 'POST /v1/dlq/replay-mutated',
    docHref: '/docs/cookbook#dlq-inspection-and-mutated-replay',
    icon: RotateCcw,
    contractNote: 'Mutated replays automatically re-encrypt updated recipients and channels with AES-256-GCM.',
    description: 'Preview recipient fixes with dryRun: true, then replay safely with automatic re-encryption.',
    languages: {
      ts: `const res = await fetch('http://localhost:3000/v1/dlq/replay-mutated', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    messageIds: ['msg_01J0N7C0W7X2R6S8V9Q9B1E4G3'],
    dryRun: true,
    mutations: {
      recipients: { email: 'corrected@example.com' },
      metadata: { remediationReason: 'Fixed typo in address' },
    },
  }),
});
console.log(await res.json());`,
      py: `import os, requests

res = requests.post(
    f"{os.environ.get('CONVEY_BASE_URL', 'http://localhost:3000')}/v1/dlq/replay-mutated",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "messageIds": ["msg_01J0N7C0W7X2R6S8V9Q9B1E4G3"],
        "dryRun": True,
        "mutations": {
            "recipients": {"email": "corrected@example.com"},
            "metadata": {"remediationReason": "Fixed typo in address"},
        },
    },
    timeout=15,
)
print(res.json())`,
      go: `package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"os"
)

func main() {
	body := []byte(\`{"messageIds":["msg_01J0N7C0W7X2R6S8V9Q9B1E4G3"],"dryRun":true,"mutations":{"recipients":{"email":"corrected@example.com"}}}\`)
	req, _ := http.NewRequest("POST", "http://localhost:3000/v1/dlq/replay-mutated", bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("CONVEY_API_KEY"))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)
	fmt.Println(string(out))
}`,
      curl: `curl -X POST http://localhost:3000/v1/dlq/replay-mutated \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "messageIds": ["msg_01J0N7C0W7X2R6S8V9Q9B1E4G3"],
    "dryRun": true,
    "mutations": { "recipients": { "email": "corrected@example.com" } }
  }'`,
    },
    expectedStatus: '200 OK',
    expectedBody:
      '{\n  "dryRun": true,\n  "dryRunResults": [{ "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3", "wouldReplay": true }]\n}',
  },
  {
    id: 'webhook-verify',
    title: 'Signed Webhook Verification',
    shortTitle: 'Webhooks',
    endpoint: 'X-Convey-Signature',
    docHref: '/docs/webhooks#verify-the-signature-before-parsing',
    icon: Activity,
    contractNote: 'Verify raw bytes of timestamp.rawBody before JSON.parse; handle { event, timestamp, data }.',
    description: 'Validate incoming webhook signatures using constant-time HMAC-SHA256 verification.',
    languages: {
      ts: `import { verifyWebhookSignature } from '@convey/sdk';

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get('x-convey-signature') ?? '';
  const rawBody = await request.text();

  if (!(await verifyWebhookSignature(rawBody, signature, process.env.CONVEY_WEBHOOK_SECRET!, 300))) {
    return new Response('Invalid signature', { status: 401 });
  }

  const payload = JSON.parse(rawBody) as { event: string; data: { messageId: string } };
  console.log(payload.event, payload.data.messageId);
  return Response.json({ received: true });
}`,
      py: `import hashlib, hmac, json

def verify_convey_webhook(raw_body: bytes, signature_header: str, secret: str) -> dict:
    parts = dict(item.split("=", 1) for item in signature_header.split(",") if "=" in item)
    signed_payload = f"{parts['t']}.".encode() + raw_body
    expected = hmac.new(secret.encode(), signed_payload, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, parts.get("v1", "")):
        raise ValueError("Invalid webhook signature")
    return json.loads(raw_body)`,
      go: `package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"time"

	convey "github.com/hamidrezakks/convey/packages/sdk-go"
)

func handleWebhook(w http.ResponseWriter, r *http.Request) {
	rawBody, _ := io.ReadAll(r.Body)
	sig := r.Header.Get("X-Convey-Signature")
	if !convey.VerifyWebhookSignature(rawBody, sig, os.Getenv("CONVEY_WEBHOOK_SECRET"), 300*time.Second) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	var evt struct {
		Event     string                 \`json:"event"\`
		Timestamp string                 \`json:"timestamp"\`
		Data      map[string]interface{} \`json:"data"\`
	}
	_ = json.Unmarshal(rawBody, &evt)
	w.WriteHeader(http.StatusOK)
}`,
      curl: `curl -X POST http://localhost:3000/v1/webhook-subscriptions \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://your-service.example/webhooks/convey",
    "events": ["message.sent", "message.delivered", "message.failed"]
  }'`,
    },
    expectedStatus: '200 OK',
    expectedBody:
      '{\n  "event": "message.delivered",\n  "timestamp": "2026-10-10T12:00:01.000Z",\n  "data": { "messageId": "msg_01J0N7...", "channel": "email", "status": "delivered" }\n}',
  },
  {
    id: 'plugins-inbox-prefs',
    title: 'Inbox & RFC 8058 Preferences',
    shortTitle: 'Inbox & Prefs',
    endpoint: 'POST /api/v1/plugins/...',
    docHref: '/docs/plugins-examples',
    icon: BellRing,
    contractNote: '@convey/plugins runs on port 3001 with topic/quiet-hour checks & RFC 8058 unsubscribe.',
    description: 'Check channel opt-ins and quiet hours or manage in-app inbox notifications.',
    languages: {
      ts: `const res = await fetch('http://localhost:3001/api/v1/plugins/preferences/check', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    tenantId: 'local-tenant',
    recipientId: 'customer-482',
    channel: 'email',
    topicKey: 'order_updates',
  }),
});
console.log(await res.json());`,
      py: `import os, requests

res = requests.post(
    "http://localhost:3001/api/v1/plugins/preferences/check",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "tenantId": "local-tenant",
        "recipientId": "customer-482",
        "channel": "email",
        "topicKey": "order_updates",
    },
    timeout=10,
)
print(res.json())`,
      go: `package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"os"
)

func main() {
	body := []byte(\`{"tenantId":"local-tenant","recipientId":"customer-482","channel":"email","topicKey":"order_updates"}\`)
	req, _ := http.NewRequest("POST", "http://localhost:3001/api/v1/plugins/preferences/check", bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("CONVEY_API_KEY"))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)
	fmt.Println(string(out))
}`,
      curl: `curl -X POST http://localhost:3001/api/v1/plugins/preferences/check \\
  -H "Authorization: Bearer $CONVEY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "tenantId": "local-tenant",
    "recipientId": "customer-482",
    "channel": "email",
    "topicKey": "order_updates"
  }'`,
    },
    expectedStatus: '200 OK',
    expectedBody: '{\n  "success": true,\n  "allowed": true\n}',
  },
];

const PRESETS = [
  {
    id: 'otp-login',
    label: 'OTP Login',
    mode: 'direct' as DispatchMode,
    channel: 'sms' as ChannelType,
    priority: 'CRITICAL',
    recipient: '+14155552671',
    userId: 'customer-482',
    subject: 'Security Verification Code',
    body: 'Your Convey verification code is 849201. Valid for 10 minutes.',
  },
  {
    id: 'order-shipped',
    label: 'Order Shipped',
    mode: 'direct' as DispatchMode,
    channel: 'whatsapp' as ChannelType,
    priority: 'HIGH',
    recipient: '+14155552671',
    userId: 'customer-482',
    subject: 'Order Shipped',
    body: 'Order #ORD-98421 has shipped and arrives Thursday.',
  },
  {
    id: 'deploy-alert',
    label: 'Deploy Alert',
    mode: 'direct' as DispatchMode,
    channel: 'slack' as ChannelType,
    priority: 'HIGH',
    recipient: 'C0123456789',
    userId: 'ops-bot',
    subject: 'Production Alert',
    body: ':rotating_light: us-east-1 API latency stabilized at 18ms p95.',
  },
  {
    id: 'userid-fanout',
    label: 'User ID Fan-Out',
    mode: 'gateway' as DispatchMode,
    channel: 'email' as ChannelType,
    priority: 'HIGH',
    recipient: 'alice@example.com',
    userId: 'alice',
    subject: 'Order #482 Confirmed',
    body: 'Hello Alice, your order #482 is confirmed and ready for dispatch.',
  },
];

export function ApiStudioSection() {
  const uid = useId();
  const [studioMode, setStudioMode] = useState<StudioMode>('recipes');
  const [activeRecipeId, setActiveRecipeId] = useState<string>('otp-idempotency');
  const [lang, setLang] = useState<LangKey>('ts');
  const [copied, setCopied] = useState(false);

  // Builder state
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>('direct');
  const [channel, setChannel] = useState<ChannelType>('sms');
  const [recipient, setRecipient] = useState('+14155552671');
  const [userId, setUserId] = useState('customer-482');
  const [subject, setSubject] = useState('Security Verification Code');
  const [body, setBody] = useState('Your Convey verification code is 849201. Valid for 10 minutes.');
  const [priority, setPriority] = useState('CRITICAL');
  const [simulatedJson, setSimulatedJson] = useState<string | null>(null);

  const activeRecipe = RECIPES.find((r) => r.id === activeRecipeId) ?? RECIPES[0];

  const getBuilderCode = (): string => {
    const q = (v: string) => JSON.stringify(v);
    const prioMap: Record<string, string> = {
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
    const payload = {
      idempotencyKey: 'example-dispatch-482',
      userId,
      team: 'orders',
      category: 'transactional',
      country: 'US',
      priority: prioMap[priority],
      ...(dispatchMode === 'direct' ? { recipients } : {}),
      channels: [{ channel: wireChannel, content }],
    };

    if (lang === 'curl') {
      const target = dispatchMode === 'gateway' ? '$GATEWAY_URL/v1/messages' : 'http://localhost:3000/v1/messages';
      return `curl -X POST ${target} \\\n  -H "Authorization: Bearer $CONVEY_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(payload, null, 2).replace(/'/g, "'\\''")}'`;
    }

    if (lang === 'ts') {
      if (dispatchMode === 'gateway') {
        return `const res = await fetch(\`\${process.env.GATEWAY_URL ?? 'http://localhost:8080'}/v1/messages\`, {\n  method: 'POST',\n  headers: { Authorization: \`Bearer \${process.env.CONVEY_API_KEY!}\`, 'Content-Type': 'application/json' },\n  body: JSON.stringify(${JSON.stringify(payload, null, 2)}),\n});\nconsole.log(await res.json());`;
      }
      return `import { Channel, Convey, MessagePriority } from '@convey/sdk';\n\nconst convey = new Convey({\n  apiKey: process.env.CONVEY_API_KEY!,\n  baseUrl: 'http://localhost:3000',\n  teamId: 'orders',\n});\n\nconst res = await convey.messages.send({\n  channel: Channel.${channel === 'push' ? 'PUSH' : channel.toUpperCase()},\n  recipient: ${q(recipient)},\n  userId: ${q(userId)},\n  priority: MessagePriority.${priority},\n  idempotencyKey: 'example-dispatch-482',\n  content: { ${channel === 'email' || channel === 'push' ? `subject: ${q(subject)}, ` : ''}body: ${q(body)} },\n});\nconsole.log(res.messageId, res.state);`;
    }

    if (lang === 'py') {
      if (dispatchMode === 'gateway') {
        return `import os, requests\n\nres = requests.post(\n    f"{os.environ.get('GATEWAY_URL', 'http://localhost:8080')}/v1/messages",\n    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},\n    json=${JSON.stringify(payload, null, 4)},\n    timeout=15,\n)\nprint(res.json())`;
      }
      return `import os\nfrom convey import Convey, Channel, MessagePriority\n\nclient = Convey(api_key=os.environ["CONVEY_API_KEY"], base_url="http://localhost:3000", team_id="orders")\nres = client.messages.send(\n    channel=Channel.${channel.toUpperCase()},\n    recipient=${q(recipient)},\n    user_id=${q(userId)},\n    priority=MessagePriority.${priority},\n    idempotency_key="example-dispatch-482",\n    content={${channel === 'email' || channel === 'push' ? `"subject": ${q(subject)}, ` : ''}"body": ${q(body)}},\n)\nprint(res.message_id, res.state)`;
    }

    const goCh = { sms: 'SMS', email: 'Email', whatsapp: 'WhatsApp', slack: 'Slack', push: 'Push' }[channel];
    const goPr = { CRITICAL: 'Critical', HIGH: 'High', DEFAULT: 'Default', LOW: 'Low' }[priority] ?? 'High';
    return `package main\n\nimport (\n\t"context"\n\t"fmt"\n\t"os"\n\tconvey "github.com/hamidrezakks/convey/packages/sdk-go"\n)\n\nfunc main() {\n\tclient := convey.NewClient(os.Getenv("CONVEY_API_KEY"),\n\t\tconvey.WithBaseURL("${dispatchMode === 'gateway' ? 'http://localhost:8080' : 'http://localhost:3000'}"),\n\t\tconvey.WithTeamID("orders"),\n\t)\n\tres, err := client.Messages.Send(context.Background(), convey.SendMessageRequest{\n\t\tChannel:        convey.Channel${goCh},\n\t\t${dispatchMode === 'direct' ? `Recipient:      ${q(recipient)},\n\t\t` : ''}UserID:         ${q(userId)},\n\t\tPriority:       convey.Priority${goPr},\n\t\tIdempotencyKey: "example-dispatch-482",\n\t\tContent:        &convey.MessageContent{${channel === 'email' || channel === 'push' ? `Subject: ${q(subject)}, ` : ''}Body: ${q(body)}},\n\t})\n\tif err != nil { panic(err) }\n\tfmt.Println(res.MessageID, res.State)\n}`;
  };

  const activeCode = studioMode === 'recipes' ? activeRecipe.languages[lang] : getBuilderCode();

  const handleCopy = async () => {
    const ok = await copyToClipboard(activeCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section id="studio" className="py-16 sm:py-24 bg-[#f8f9fb] border-y border-zinc-200/90 scroll-mt-16">
      <div id="recipes" className="scroll-mt-16" />
      <div id="playground" className="scroll-mt-16" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header + Mode Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-blue-600 font-semibold">
              Unified API Studio
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 font-display tracking-[-0.03em]">
              Production Recipes &amp; Custom Payload Builder
            </h2>
            <p className="text-sm sm:text-base text-zinc-600">
              Browse 8 verified multi-language workflows or compose your own Direct / Go Gateway payload across
              TypeScript, Python, Go, and cURL.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="API Studio mode"
            className="inline-flex items-center p-1 rounded-xl bg-white border border-zinc-200 shadow-xs self-start lg:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'recipes'}
              onClick={() => setStudioMode('recipes')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[36px] ${
                studioMode === 'recipes' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Production Recipes (8)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'builder'}
              onClick={() => setStudioMode('builder')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[36px] ${
                studioMode === 'builder' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Custom Payload Builder
            </button>
          </div>
        </div>

        {/* Unified IDE Frame */}
        <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Light Sidebar */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-200 p-4 sm:p-6 space-y-4">
            {studioMode === 'recipes' ? (
              <>
                <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">Select Workflow</div>
                <div
                  role="tablist"
                  aria-label="Integration recipes"
                  className="grid grid-cols-2 lg:grid-cols-1 gap-1.5"
                >
                  {RECIPES.map((r) => {
                    const Icon = r.icon;
                    const selected = r.id === activeRecipeId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveRecipeId(r.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs transition-all cursor-pointer border ${
                          selected
                            ? 'bg-blue-50/80 border-blue-200 text-zinc-950 font-semibold'
                            : 'bg-white border-transparent hover:bg-zinc-50 text-zinc-600'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-blue-600' : 'text-zinc-400'}`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{r.title}</span>
                        </span>
                        <span className="hidden sm:inline text-[10px] font-mono text-zinc-400 shrink-0">
                          {r.shortTitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 truncate">
                      {activeRecipe.endpoint}
                    </span>
                    <Link
                      href={activeRecipe.docHref}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-950 hover:text-blue-600 shrink-0"
                    >
                      <span>Docs</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">{activeRecipe.contractNote}</p>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {/* Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-mono text-zinc-500 mr-1 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-blue-600" aria-hidden="true" />
                    Presets:
                  </span>
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDispatchMode(p.mode);
                        setChannel(p.channel);
                        setPriority(p.priority);
                        setRecipient(p.recipient);
                        setUserId(p.userId);
                        setSubject(p.subject);
                        setBody(p.body);
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Dispatch Mode */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 border border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setDispatchMode('direct')}
                    className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      dispatchMode === 'direct' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
                    }`}
                  >
                    Direct API
                  </button>
                  <button
                    type="button"
                    onClick={() => setDispatchMode('gateway')}
                    className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      dispatchMode === 'gateway' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
                    }`}
                  >
                    Go Gateway (userId)
                  </button>
                </div>

                {/* Channels */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'sms', label: 'SMS', icon: MessageSquare },
                      { id: 'email', label: 'Email', icon: Mail },
                      { id: 'whatsapp', label: 'WhatsApp', icon: Radio },
                      { id: 'slack', label: 'Slack', icon: MessageSquare },
                      { id: 'push', label: 'Push', icon: Bell },
                    ] as const
                  ).map((c) => {
                    const Icon = c.icon;
                    const active = channel === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setChannel(c.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                          active
                            ? 'bg-zinc-950 text-white border-zinc-950'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>

                {dispatchMode === 'gateway' ? (
                  <div className="space-y-1">
                    <label htmlFor={`${uid}-uid`} className="block text-xs font-medium text-zinc-700">
                      Customer User ID
                    </label>
                    <input
                      id={`${uid}-uid`}
                      type="text"
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-mono text-zinc-950"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label htmlFor={`${uid}-rec`} className="block text-xs font-medium text-zinc-700">
                      Recipient
                    </label>
                    <input
                      id={`${uid}-rec`}
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-mono text-zinc-950"
                    />
                  </div>
                )}

                {(channel === 'email' || channel === 'push') && (
                  <div className="space-y-1">
                    <label htmlFor={`${uid}-subj`} className="block text-xs font-medium text-zinc-700">
                      Subject / Title
                    </label>
                    <input
                      id={`${uid}-subj`}
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-mono text-zinc-950"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor={`${uid}-body`} className="block text-xs font-medium text-zinc-700">
                    Content
                  </label>
                  <textarea
                    id={`${uid}-body`}
                    rows={2}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 bg-white p-2.5 text-xs font-mono text-zinc-950 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <div className="space-y-1">
                    <label htmlFor={`${uid}-prio`} className="block text-xs font-medium text-zinc-700">
                      Priority
                    </label>
                    <select
                      id={`${uid}-prio`}
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-2 text-xs font-mono text-zinc-950"
                    >
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="DEFAULT">DEFAULT</option>
                      <option value="LOW">LOW</option>
                    </select>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() =>
                      setSimulatedJson(
                        JSON.stringify(
                          {
                            messageId: 'msg_01ARZ3NDEKTSV4RRFFQ69G5FAV',
                            state: 'accepted',
                            createdAt: '2026-10-10T09:00:00.000Z',
                          },
                          null,
                          2,
                        ),
                      )
                    }
                    className="h-[36px]"
                  >
                    Simulate 202
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right Obsidian Code & Response Panel */}
          <div className="lg:col-span-7 bg-[#0b0f17] flex flex-col">
            <div className="px-4 py-3 bg-[#121826] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="SDK language" className="flex items-center gap-1.5 overflow-x-auto">
                {(['ts', 'py', 'go', 'curl'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={lang === l}
                    onClick={() => setLang(l)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors cursor-pointer min-h-[30px] ${
                      lang === l
                        ? 'bg-blue-500/20 text-sky-300 font-semibold border border-sky-500/30'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {l === 'ts' ? 'TypeScript' : l === 'py' ? 'Python' : l === 'go' ? 'Go' : 'cURL'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 cursor-pointer min-h-[32px]"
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
            </div>

            <div className="p-4 sm:p-5 overflow-x-auto touch-scroll flex-1 max-h-[420px]">
              <CodeBlock code={activeCode} lang={LANG_TO_CODE[lang]} />
            </div>

            {/* Expected Response Strip */}
            <div className="px-4 sm:px-5 py-3.5 bg-[#0f1522] border-t border-slate-800 space-y-2" aria-live="polite">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                  {studioMode === 'recipes' ? 'Expected Response' : 'Simulated Response'}
                </span>
                <Badge variant="success" size="sm" className="text-[10px] font-mono">
                  {studioMode === 'recipes' ? activeRecipe.expectedStatus : '202 ACCEPTED'}
                </Badge>
              </div>
              <CodeBlock
                code={
                  studioMode === 'recipes'
                    ? activeRecipe.expectedBody
                    : (simulatedJson ?? '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FAV",\n  "state": "accepted"\n}')
                }
                lang="json"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
