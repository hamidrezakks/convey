'use client';

import {
  Activity,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Copy,
  Flame,
  Globe,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';
import type { CodeLanguage } from '../../lib/syntax-highlight';
import { copyToClipboard } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { CodeBlock } from '../ui/CodeBlock';

type RecipeLang = 'ts' | 'py' | 'go' | 'curl';

interface Recipe {
  id: string;
  title: string;
  shortTitle: string;
  endpoint: string;
  docHref: string;
  icon: React.ElementType;
  contractNote: string;
  description: string;
  languages: Record<RecipeLang, string>;
  expectedResponse: {
    status: string;
    body: string;
  };
}

const LANG_MAP: Record<RecipeLang, CodeLanguage> = {
  ts: 'ts',
  py: 'py',
  go: 'go',
  curl: 'bash',
};

const recipes: Recipe[] = [
  {
    id: 'otp-idempotency',
    title: '1. Idempotent Critical OTP',
    shortTitle: 'OTP Idempotency',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/examples#idempotent-critical-otp',
    icon: ShieldAlert,
    contractNote: 'Owner-token guarded SET NX replays matching retries for 24h; mismatches return 409.',
    description:
      'Submit a critical SMS challenge with a deterministic idempotencyKey. Retries with the same payload replay the saved 202 acceptance.',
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
    expectedResponse: {
      status: '202 ACCEPTED',
      body: '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FAV",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
    },
  },
  {
    id: 'gateway-userid',
    title: '2. Send by userId (Go Gateway)',
    shortTitle: 'Go Gateway',
    endpoint: 'POST $GATEWAY_URL/v1/messages',
    docHref: '/docs/gateway',
    icon: Globe,
    contractNote: 'Batches up to 100 unique users per customer API call; no DB or Redis required.',
    description:
      'Omit recipient addresses and pass userId. The Go Gateway verifies caller scope against Convey, batches customer lookups, and forwards the enriched payload.',
    languages: {
      ts: `// Run local simulator first: bun run mock:gateway
const res = await fetch(\`\${process.env.GATEWAY_URL}/v1/messages\`, {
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
	body := []byte(\`{
		"userId": "alice",
		"idempotencyKey": "order-482-email-v1",
		"category": "transactional",
		"country": "US",
		"channels": [
			{"channel": "email", "content": {"subject": "Confirmed", "text": "Order #482 ready."}},
			{"channel": "sms", "content": {"text": "Order #482 ready."}}
		]
	}\`)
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
    expectedResponse: {
      status: '202 ACCEPTED',
      body: '{\n  "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
    },
  },
  {
    id: 'channel-fallback',
    title: '3. WhatsApp -> SMS Fallback',
    shortTitle: 'Channel Fallback',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/cookbook#whatsapp-to-sms-fallback',
    icon: Zap,
    contractNote: 'Worker triggers fallback.rules when the primary channel reaches permanent failure.',
    description:
      'Attempt WhatsApp first with a configured template, and automatically dispatch SMS if WhatsApp fails permanently.',
    languages: {
      ts: `import { Convey } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'orders',
});

const res = await convey.messages.send({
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
			map[string]interface{}{
				"channel": "whatsapp",
				"content": map[string]interface{}{"template": "order_confirmed", "language": "en", "variables": map[string]string{"orderId": "482"}},
			},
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
    "channels": [{
      "channel": "whatsapp",
      "content": { "template": "order_confirmed", "language": "en", "variables": { "orderId": "482" } }
    }],
    "fallback": {
      "rules": [{
        "when": { "channel": "whatsapp", "event": "failed" },
        "send": [{ "channel": "sms", "content": { "text": "Order 482 confirmed." } }]
      }]
    }
  }'`,
    },
    expectedResponse: {
      status: '202 ACCEPTED',
      body: '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FAV",\n  "state": "accepted",\n  "createdAt": "2026-10-10T09:00:00.000Z"\n}',
    },
  },
  {
    id: 'scheduled-message',
    title: '4. Scheduled & Expiring Message',
    shortTitle: 'Scheduling',
    endpoint: 'POST /v1/messages',
    docHref: '/docs/cookbook#scheduled-and-expiring-messages',
    icon: CalendarClock,
    contractNote: '<=30m due enters BullMQ directly; >30m stays in PostgreSQL 18 until promoted.',
    description:
      'Schedule future reminders with an explicit expiration window so stale notifications are automatically skipped if delayed past expiresAt.',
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
});

console.log(scheduled.messageId, scheduled.state);`,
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
        "channels": [{
            "channel": "email",
            "content": {"subject": "Renewal tomorrow", "text": "Your subscription renews in 24 hours."},
        }],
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
    "channels": [{
      "channel": "email",
      "content": { "subject": "Renewal tomorrow", "text": "Your subscription renews in 24 hours." }
    }]
  }'`,
    },
    expectedResponse: {
      status: '202 ACCEPTED',
      body: '{\n  "messageId": "msg_01ARZ3NDEKTSV4RRFFQ69G5FBW",\n  "state": "scheduled",\n  "scheduledAt": "2027-01-10T09:00:00.000Z"\n}',
    },
  },
  {
    id: 'bulk-dispatch',
    title: '5. Bulk Dispatch (Up to 500)',
    shortTitle: 'Bulk Dispatch',
    endpoint: 'POST /v1/messages/bulk',
    docHref: '/docs/examples#bulk-dispatch',
    icon: Flame,
    contractNote: 'Inspect per-item statusCode and body in items[]; each item keeps its own idempotencyKey.',
    description:
      'Submit up to 500 messages in a single bulk call. Partial validation or idempotency conflicts report per item without failing valid messages.',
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
      {
        idempotencyKey: 'digest-2026-10-two',
        userId: 'user-2',
        team: 'orders',
        category: 'marketing',
        country: 'US',
        priority: 'marketing',
        recipients: { email: 'two@example.test' },
        channels: [{ channel: 'email', content: { subject: 'Weekly Summary', text: 'Your report is ready.' } }],
      },
    ],
  }),
});

const bulk = await res.json();
console.log(bulk.total, bulk.items);`,
      py: `import os, requests

res = requests.post(
    f"{os.environ.get('CONVEY_BASE_URL', 'http://localhost:3000')}/v1/messages/bulk",
    headers={"Authorization": f"Bearer {os.environ['CONVEY_API_KEY']}"},
    json={
        "messages": [
            {
                "idempotencyKey": "digest-2026-10-one",
                "userId": "user-1",
                "team": "orders",
                "category": "marketing",
                "country": "US",
                "priority": "marketing",
                "recipients": {"email": "one@example.test"},
                "channels": [{"channel": "email", "content": {"subject": "Weekly Summary", "text": "Your report is ready."}}],
            },
            {
                "idempotencyKey": "digest-2026-10-two",
                "userId": "user-2",
                "team": "orders",
                "category": "marketing",
                "country": "US",
                "priority": "marketing",
                "recipients": {"email": "two@example.test"},
                "channels": [{"channel": "email", "content": {"subject": "Weekly Summary", "text": "Your report is ready."}}],
            },
        ]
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
	payload := []byte(\`{
		"messages": [
			{"idempotencyKey":"digest-2026-10-one","userId":"user-1","team":"orders","category":"marketing","country":"US","priority":"marketing","recipients":{"email":"one@example.test"},"channels":[{"channel":"email","content":{"subject":"Weekly Summary","text":"Your report is ready."}}]},
			{"idempotencyKey":"digest-2026-10-two","userId":"user-2","team":"orders","category":"marketing","country":"US","priority":"marketing","recipients":{"email":"two@example.test"},"channels":[{"channel":"email","content":{"subject":"Weekly Summary","text":"Your report is ready."}}]}
		]
	}\`)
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
    "messages": [
      {
        "idempotencyKey": "digest-2026-10-one",
        "userId": "user-1",
        "team": "orders",
        "category": "marketing",
        "country": "US",
        "priority": "marketing",
        "recipients": { "email": "one@example.test" },
        "channels": [{ "channel": "email", "content": { "subject": "Summary", "text": "Ready." } }]
      },
      {
        "idempotencyKey": "digest-2026-10-two",
        "userId": "user-2",
        "team": "orders",
        "category": "marketing",
        "country": "US",
        "priority": "marketing",
        "recipients": { "email": "two@example.test" },
        "channels": [{ "channel": "email", "content": { "subject": "Summary", "text": "Ready." } }]
      }
    ]
  }'`,
    },
    expectedResponse: {
      status: '202 ACCEPTED',
      body: '{\n  "total": 2,\n  "items": [\n    { "index": 0, "statusCode": 202, "body": { "messageId": "msg_01...FAV", "state": "accepted" } },\n    { "index": 1, "statusCode": 202, "body": { "messageId": "msg_01...FAW", "state": "accepted" } }\n  ]\n}',
    },
  },
  {
    id: 'dlq-replay',
    title: '6. DLQ Mutated Replay & Dry-Run',
    shortTitle: 'DLQ Replay',
    endpoint: 'POST /v1/dlq/replay-mutated',
    docHref: '/docs/cookbook#dlq-inspection-and-mutated-replay',
    icon: RotateCcw,
    contractNote: 'Mutated replays automatically re-encrypt updated recipients and channels with AES-256-GCM.',
    description:
      'Fix a bounced email or payload on failed messages, preview changes with dryRun: true, and replay safely with automatic envelope re-encryption.',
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
	body := []byte(\`{
		"messageIds": ["msg_01J0N7C0W7X2R6S8V9Q9B1E4G3"],
		"dryRun": true,
		"mutations": {
			"recipients": {"email": "corrected@example.com"},
			"metadata": {"remediationReason": "Fixed typo in address"}
		}
	}\`)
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
    "mutations": {
      "recipients": { "email": "corrected@example.com" },
      "metadata": { "remediationReason": "Fixed typo in address" }
    }
  }'`,
    },
    expectedResponse: {
      status: '200 OK',
      body: '{\n  "dryRun": true,\n  "dryRunResults": [{\n    "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3",\n    "wouldReplay": true\n  }]\n}',
    },
  },
  {
    id: 'webhook-verify',
    title: '7. Signed Webhook Verification',
    shortTitle: 'Webhooks',
    endpoint: 'X-Convey-Signature (HMAC-SHA256)',
    docHref: '/docs/webhooks#verify-the-signature-before-parsing',
    icon: Activity,
    contractNote: 'Verify raw bytes of timestamp.rawBody before JSON.parse; handle { event, timestamp, data }.',
    description:
      'Validate incoming customer webhook signatures using constant-time HMAC-SHA256 over raw UTF-8 request bytes, then process events idempotently.',
    languages: {
      ts: `import { verifyWebhookSignature } from '@convey/sdk';

type CustomerEvent = {
  event: string;
  timestamp: string;
  data: { messageId: string; channel: string; status: string };
};

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get('x-convey-signature') ?? '';
  const rawBody = await request.text();

  if (!(await verifyWebhookSignature(rawBody, signature, process.env.CONVEY_WEBHOOK_SECRET!, 300))) {
    return new Response('Invalid signature', { status: 401 });
  }

  const payload = JSON.parse(rawBody) as CustomerEvent;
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
    return json.loads(raw_body)

# Envelope: { "event": "message.delivered", "timestamp": "...", "data": { ... } }`,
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
    expectedResponse: {
      status: '200 OK (receiver)',
      body: '{\n  "event": "message.delivered",\n  "timestamp": "2026-10-10T12:00:01.000Z",\n  "data": { "messageId": "msg_01J0N7...", "channel": "email", "status": "delivered" }\n}',
    },
  },
  {
    id: 'plugins-inbox-prefs',
    title: '8. Inbox & RFC 8058 Preferences',
    shortTitle: 'Inbox & Prefs',
    endpoint: 'POST /api/v1/plugins/...',
    docHref: '/docs/plugins-examples',
    icon: BellRing,
    contractNote: '@convey/plugins runs on port 3001 (proxied by Console) with topic/quiet-hour checks & RFC 8058.',
    description:
      'Create in-app inbox notifications, check recipient channel opt-ins and quiet hours, and support one-click RFC 8058 email unsubscribes.',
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
    expectedResponse: {
      status: '200 OK',
      body: '{\n  "success": true,\n  "allowed": true\n}',
    },
  },
];

export function CodeRecipesSection() {
  const [activeRecipeId, setActiveRecipeId] = useState<string>('otp-idempotency');
  const [activeLang, setActiveLang] = useState<RecipeLang>('ts');
  const [copied, setCopied] = useState<boolean>(false);

  const activeRecipe = recipes.find((r) => r.id === activeRecipeId) || recipes[0];

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(activeRecipe.languages[activeLang]);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section id="recipes" className="py-16 sm:py-20 bg-[#060911] border-t border-slate-800/80 scroll-mt-16 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>Production-Pattern Recipes</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Copy-Paste Integration Examples
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            8 verified workflows across TypeScript, Python, Go, and cURL—matching the Hono wire contract, Go Gateway,
            and plugins API.
          </p>
        </div>

        {/* Recipe Selection Tabs */}
        <div
          role="tablist"
          aria-label="Integration recipes"
          className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-md max-w-6xl mx-auto"
        >
          {recipes.map((r) => {
            const Icon = r.icon;
            const isSelected = activeRecipeId === r.id;
            return (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveRecipeId(r.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-medium transition-all cursor-pointer min-h-[36px] ${
                  isSelected
                    ? 'bg-sky-500/20 text-white border border-sky-500/40 shadow-lg shadow-sky-500/10 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sky-400' : 'text-slate-500'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{r.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Recipe Content Showcase */}
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 sm:p-6 rounded-2xl border border-slate-800 bg-[#090d16] space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-sky-400 bg-sky-500/10 px-2.5 py-0.5 rounded-md border border-sky-500/20 truncate">
                  {activeRecipe.endpoint}
                </span>
              </div>

              <h3 className="text-lg sm:text-xl font-bold text-white font-display leading-snug">
                {activeRecipe.title}
              </h3>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{activeRecipe.description}</p>

              <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-[11px] sm:text-xs text-sky-200 font-mono leading-snug">
                  {activeRecipe.contractNote}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-400">Response Shape:</span>
                  <span className="text-emerald-400 font-bold">{activeRecipe.expectedResponse.status}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 overflow-x-auto touch-scroll">
                  <CodeBlock code={activeRecipe.expectedResponse.body} lang="json" />
                </div>
              </div>

              <div className="pt-1">
                <Link href={activeRecipe.docHref} className="block w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    rightIcon={<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Read Full Guide
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Code Viewer */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#090d16] overflow-hidden shadow-2xl flex flex-col">
            <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Recipe language"
                className="flex items-center gap-1.5 overflow-x-auto touch-scroll"
              >
                {(['ts', 'py', 'go', 'curl'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    role="tab"
                    aria-selected={activeLang === lang}
                    onClick={() => setActiveLang(lang)}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-mono transition-colors cursor-pointer whitespace-nowrap min-h-[32px] ${
                      activeLang === lang
                        ? 'bg-sky-500/20 text-sky-400 font-semibold border border-sky-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {lang === 'ts' ? 'TypeScript' : lang === 'py' ? 'Python' : lang === 'go' ? 'Go' : 'cURL'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                aria-label={`Copy ${activeRecipe.shortTitle} ${activeLang} snippet`}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all text-xs font-medium cursor-pointer border border-slate-700/60 active:scale-95 shrink-0 min-h-[34px]"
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

            <div className="p-3.5 sm:p-5 overflow-x-auto touch-scroll bg-[#070a12] max-h-[420px] sm:max-h-[520px]">
              <CodeBlock code={activeRecipe.languages[activeLang]} lang={LANG_MAP[activeLang]} />
            </div>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Recipe snippet copied to clipboard' : ''}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
