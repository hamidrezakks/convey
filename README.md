# Convey

**One self-hosted API for Email, SMS, WhatsApp, Push, and Chat — own your delivery pipeline, PII, and unit economics.**

[![Bun 1.4.5](https://img.shields.io/badge/Runtime-Bun%201.4.5-f472b6?style=flat-square)](https://bun.sh)
[![Hono + Zod v4](https://img.shields.io/badge/API-Hono%20%2B%20Zod%20v4-38bdf8?style=flat-square)](https://hono.dev)
[![PostgreSQL 18](https://img.shields.io/badge/Database-PostgreSQL%2018-3b82f6?style=flat-square)](https://www.postgresql.org)
[![BullMQ + Redis](https://img.shields.io/badge/Queues-BullMQ-f59e0b?style=flat-square)](https://bullmq.io)
[![Go Gateway](https://img.shields.io/badge/Gateway-Go%20%2B%20Sonic-a855f7?style=flat-square)](apps/gateway/README.md)
[![SDKs](https://img.shields.io/badge/SDKs-TS%20%C2%B7%20Python%20%C2%B7%20Go-10b981?style=flat-square)](packages/sdk)
[![Pre-release](https://img.shields.io/badge/Status-Pre--release-64748b?style=flat-square)](docs/operations/hardening-verification.md)

[Website](https://convey.barnamekon.com/) · [Documentation](https://convey.barnamekon.com/docs) · [Quickstart](https://convey.barnamekon.com/docs/quickstart) · [4-Language Examples](https://convey.barnamekon.com/docs/examples) · [Channel Payloads](https://convey.barnamekon.com/docs/channel-examples)

Convey is a standalone communication service built with **Bun 1.4.5**, **Hono**, **PostgreSQL 18**, and **BullMQ**. It accepts messages durably in a single outbox transaction, encrypts recipient PII at rest, dispatches across provider adapters with declarative fallbacks, and ships with a React operator console, inbox/preferences plugins, TypeScript/Python/Go SDKs, and an optional Go recipient gateway.

---

## Try It in 30 Seconds (Zero-Dependency Simulator)

Want to exercise the API contract before starting PostgreSQL or Redis? Start the bundled Go Gateway + customer directory simulator:

```sh
bun run mock:gateway
```

Send a multi-channel notification using only a `userId` (`alice`, `bob`, or `email-only`) against the printed URL:

```sh
export GATEWAY_URL=http://127.0.0.1:<PRINTED_PORT>
export CONVEY_API_KEY=demo-key

curl -X POST "$GATEWAY_URL/v1/messages" \
  -H "Authorization: Bearer $CONVEY_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "alice",
    "idempotencyKey": "order-482-confirm",
    "category": "transactional",
    "country": "US",
    "channels": [
      { "channel": "email", "content": { "subject": "Order confirmed", "text": "Order #482 is ready." } },
      { "channel": "sms",   "content": { "text": "Order #482 is ready." } }
    ]
  }'
```

```json
{
  "messageId": "msg_01J0N7C0W7X2R6S8V9Q9B1E4G3",
  "state": "accepted",
  "createdAt": "2026-10-10T09:00:00.000Z"
}
```

> `HTTP 202 Accepted` guarantees durable acceptance, not recipient delivery. Public identifiers are opaque `msg_<ULID>` values so internal provider message IDs never leak to callers.

---

## Why Convey?

| Capability | DIY Provider Glue | Managed Notification SaaS | Convey (Self-Hosted) |
| --- | --- | --- | --- |
| **Ingestion & Idempotency** | Ad-hoc DB inserts & race-prone retries | Vendor black-box queue | 1-RTT Redis `SET NX` (owner-token guarded) + 1 PostgreSQL 18 outbox tx (`HTTP 202`) |
| **PII & Credential Control** | Plaintext columns & scattered `.env` keys | Customer handles & payloads leave your VPC | AES-256-GCM + HKDF envelope encryption, masked PII outside `_encryptedEnvelope`, key rotation |
| **Per-Message Economics** | Direct vendor fees + ongoing glue upkeep | Per-notification SaaS markup on every send | Direct vendor pricing + opt-in 24h WhatsApp session conversion |
| **Failover & Failure Recovery** | Hand-rolled scripts & manual DB edits | Basic channel retries; limited payload mutation | Declarative `fallback.rules` & `cascade`, circuit breakers, mutated DLQ replay + `dryRun` |
| **Recipient Address Resolution** | Repeated joins across microservices | Mandatory contact sync to vendor cloud | Optional stateless Go Gateway (`userId` lookup in batched `100 → 1` calls) |
| **Scaling & Multi-Tenant Ops** | Monolith workers sharing one queue | Shared multi-tenant noisy neighbors | `CONVEY_ROLE` (`api` / `worker` / `all`) split, 16-shard Murmur32v3 outbox, DRR fairness, Prometheus metrics |

### Key Engineering Capabilities
- **Single-Transaction Durable Acceptance:** Synchronous sends execute `1` Redis/Dragonfly `SET NX` (owner-token guarded) + `1` PostgreSQL 18 transaction writing `messages` and `outbox` together.
- **Zero-Trust Envelope Encryption:** Recipient handles and channel payloads are encrypted with `AES-256-GCM` + `HKDF`, with masked PII stored outside `_encryptedEnvelope` and automatic re-encryption on mutated DLQ replays.
- **Declarative Multi-Channel Failover:** Express `fallback.rules` (e.g., WhatsApp → SMS on permanent failure) and multi-step `cascade` escalations with `cancelOnEvent` short-circuiting directly in the send payload.
- **Stateless Go Recipient Gateway:** Optionally pass `userId` instead of raw addresses; the Go proxy verifies caller scope, batches up to `100` unique user lookups into `1` customer-service call, and forwards enriched payloads.
- **Mutated DLQ Replay with Dry-Run:** Inspect dead-lettered messages, preview recipient/channel/metadata corrections with `dryRun: true`, and replay safely without touching a database console.
- **Opt-In WhatsApp 24h Session Savings:** When enabled per provider (`sessionOptimization.enabled`), eligible templates sent inside an active 24-hour inbound service window are converted to plain session text.

---

## Architecture at a Glance

```mermaid
flowchart LR
    Caller["Caller / SDKs (TS · Py · Go · REST)"] -->|"Direct or userId"| GW["Optional Go Gateway (100 to 1 userId lookup)"]
    Caller --> API["Hono + Zod v4 API"]
    GW --> API
    API -->|"1-RTT SET NX"| Redis[("Redis / DragonflyDB")]
    API -->|"1 Tx: AES-256-GCM + Outbox"| PG[("PostgreSQL 18 (Monthly Partitions)")]
    PG -->|"16-Shard Murmur32v3 SKIP LOCKED"| Relay["Sharded Outbox Relay"]
    Relay -->|"<= 30m: Priority + DRR"| Bull["BullMQ Workers"]
    Relay -->|"> 30m: scheduled_at"| Promoter["PG Schedule Promoter"]
    Promoter --> Bull
    Bull -->|"Readiness-gated + Circuit Breakers"| Providers["Email · SMS · WhatsApp · Push · Chat"]
    Providers -->|"Fail-closed callbacks"| Ingress["POST /v1/webhooks/:provider"]
    Bull -->|"HMAC-SHA256"| CustomerWH["Customer Webhooks"]
    PG --- Console["Operator Console + Plugins (Inbox / RFC 8058)"]
```

---

## Code Examples

Every workflow below is documented across **cURL, TypeScript, Python, and Go** on the [website examples hub](https://convey.barnamekon.com/docs/examples) and [cookbook](https://convey.barnamekon.com/docs/cookbook).

### 1. Idempotent Critical OTP (`TypeScript — @convey/sdk`)

```typescript
import { Channel, Convey, MessagePriority } from '@convey/sdk';

const convey = new Convey({
  apiKey: process.env.CONVEY_API_KEY!,
  baseUrl: process.env.CONVEY_BASE_URL ?? 'http://localhost:3000',
  teamId: 'orders',
});

const accepted = await convey.messages.send({
  channel: Channel.SMS,
  recipient: '+14155552671',
  userId: 'customer-482',
  team: 'orders',
  category: 'SECURITY',
  country: 'US',
  priority: MessagePriority.CRITICAL,
  idempotencyKey: 'otp-challenge-482',
  content: { body: 'Your Convey verification code is 849201.' },
});

console.log(accepted.messageId, accepted.state);
```

### 2. WhatsApp → SMS Automatic Fallback (`cURL`)

```sh
curl -X POST http://localhost:3000/v1/messages \
  -H "Authorization: Bearer $CONVEY_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "idempotencyKey": "order-482-fallback",
    "userId": "customer-482",
    "team": "orders",
    "category": "transactional",
    "country": "US",
    "priority": "transactional",
    "recipients": { "whatsapp": "+14155552671", "phone": "+14155552671" },
    "channels": [{
      "channel": "whatsapp",
      "content": { "template": "order_confirmed", "language": "en", "variables": { "orderId": "482" } }
    }],
    "fallback": {
      "rules": [{
        "when": { "channel": "whatsapp", "event": "failed" },
        "send": [{ "channel": "sms", "content": { "text": "Order #482 is confirmed." } }]
      }]
    }
  }'
```

### 3. Transactional Email (`Python — convey-sdk`)

```python
import os
from convey import Channel, Convey, MessagePriority

client = Convey(
    api_key=os.environ["CONVEY_API_KEY"],
    base_url=os.environ.get("CONVEY_BASE_URL", "http://localhost:3000"),
    team_id="orders",
)

accepted = client.messages.send(
    channel=Channel.EMAIL,
    recipient="customer@example.com",
    user_id="customer-482",
    team="orders",
    category="transactional",
    country="US",
    priority=MessagePriority.HIGH,
    idempotency_key="order-482-receipt",
    content={"subject": "Order #482 confirmed", "text": "Your shipment is being prepared."},
)

print(accepted.message_id, accepted.state)
```

### 4. Typed Send & Signed Webhook Verification (`Go — packages/sdk-go`)

```go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"

	convey "github.com/hamidrezakks/convey/packages/sdk-go"
)

func sendExample(ctx context.Context) {
	client := convey.NewClient(os.Getenv("CONVEY_API_KEY"),
		convey.WithBaseURL("http://localhost:3000"),
		convey.WithTeamID("orders"),
	)
	res, err := client.Messages.Send(ctx, convey.SendMessageRequest{
		Channel:        convey.ChannelSMS,
		Recipient:      "+14155552671",
		UserID:         "customer-482",
		Team:           "orders",
		Category:       "transactional",
		Country:        "US",
		Priority:       convey.PriorityHigh,
		IdempotencyKey: "order-482-go",
		Content:        &convey.MessageContent{Body: "Order #482 confirmed."},
	})
	if err != nil {
		panic(err)
	}
	fmt.Println(res.MessageID, res.State)
}

func webhookHandler(w http.ResponseWriter, r *http.Request) {
	rawBody, _ := io.ReadAll(r.Body)
	sig := r.Header.Get("X-Convey-Signature")
	if !convey.VerifyWebhookSignature(rawBody, sig, os.Getenv("CONVEY_WEBHOOK_SECRET"), 300*time.Second) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	var evt struct {
		Event     string                 `json:"event"`
		Timestamp string                 `json:"timestamp"`
		Data      map[string]interface{} `json:"data"`
	}
	_ = json.Unmarshal(rawBody, &evt)
	w.WriteHeader(http.StatusOK)
}
```

Explore more guides:
- [Core Examples (Go Gateway, OTP, Bulk 500, Timeline & Trace)](https://convey.barnamekon.com/docs/examples)
- [All 7 Channel Payloads (Email, SMS, WhatsApp, FCM, APNs, Slack, Telegram)](https://convey.barnamekon.com/docs/channel-examples)
- [Workflow Cookbook (Fallback, Cascade, Scheduling, Batches, DLQ Replay, Sandbox)](https://convey.barnamekon.com/docs/cookbook)
- [Plugins Examples (In-App Inbox & RFC 8058 Preferences)](https://convey.barnamekon.com/docs/plugins-examples)

---

## Repository Structure

| Directory | Purpose |
| --- | --- |
| `apps/server` | Hono HTTP API, BullMQ/outbox workers, PostgreSQL 18 migrations, and provider adapters |
| `apps/gateway` | Stateless Go recipient-resolution proxy (`100 → 1` batching); [usage](apps/gateway/USAGE.md) and [customer service guide](apps/gateway/CUSTOMER_SERVICE.md) |
| `apps/web` | React operator console and same-origin production proxy |
| `apps/plugins` | Optional in-app inbox (SSE) and recipient preferences / RFC 8058 unsubscribe APIs |
| `apps/mock-server` | Local provider simulator for deterministic offline testing |
| `apps/website` | Next.js + Fumadocs landing page and documentation portal |
| `packages/sdk` | TypeScript / JavaScript client SDK (`@convey/sdk`) |
| `packages/sdk-py` | Python sync/async client SDK (`convey-sdk`) |
| `packages/sdk-go` | Zero-dependency Go client SDK |

---

## Local Setup & Operator Console

Use the Bun version in `.bun-version` (`1.4.5`), PostgreSQL 18, and a Redis-compatible service (e.g., DragonflyDB). Use a disposable database for tests; integration suites create and remove fixtures.

```sh
bun install --frozen-lockfile
cp .env.example .env
# Configure DATABASE_URL and REDIS_URL in .env for your local services.
bun run db:migrate
bun run dev:server
```

Authentication is enabled by default. Provision an active tenant in your initialized database:

```sql
INSERT INTO tenants (id, name, status)
VALUES ('local-tenant', 'Local development', 'active');
```

Create an application credential for its globally unique team:

```sh
bun apps/server/scripts/create-api-key.ts local-tenant local-team application DEVELOPER tenant production
```

The key insertion trigger registers `local-team` to `local-tenant` and rejects teams already owned by another tenant. The script prints an `sk_live_` secret once and stores only its hash. Send it as `Authorization: Bearer <key>` or `x-api-key`; the message `team` field must match the key's team.

For the operator console and optional plugins service, provision a separate privileged platform credential:

```sh
bun apps/server/scripts/create-api-key.ts local-tenant local-team operator ORG_ADMIN platform production
bun run dev:plugins
bun run dev:web
```

Configure delivery providers through the operator console or `POST /v1/admin/providers/register` (provider credentials are encrypted at rest; root `.env.example` values do not auto-configure adapters). Platform credentials stay in tab memory and clear on reload/sign-out—keep them out of client applications.

For an isolated local experiment only, `CONVEY_REQUIRE_AUTH=false` enables a development auth bypass (rejected in production). For horizontal scaling, split HTTP ingestion and background workers via `CONVEY_ROLE` (`api`, `worker`, or `all`), backed by PostgreSQL advisory locks on scheduled maintenance jobs.

---

## Containers & Deployment

The root `Dockerfile` builds `server`, `web`, `plugins`, and `mock-server` targets (`apps/server` runs HTTP and workers together by default, or splits via `CONVEY_ROLE`).

- `docker-compose.yml` includes local provider simulation and development credentials for evaluation—review secrets, TLS termination, and port exposure before non-local use.
- `docker-compose.service.yml` attaches applications to an existing service network (`CONVEY_API_INTERNAL_URL` and `CONVEY_PLUGINS_INTERNAL_URL` for console proxying).
- Deployment guides: [Docker deployment](docs/deployment-docker.md), [Go Gateway deployment](apps/gateway/USAGE.md), and [Website deployment](docs/deployment-website.md).

---

## Validation

```sh
bun run biome:check
bun run typecheck
bun run test:web
bun run test:sdks
# Against an isolated test database and Redis instance:
bun run db:migrate
CONVEY_REQUIRE_AUTH=true bun test apps/server/tests/hardening
CONVEY_REQUIRE_AUTH=true bun test packages/sdk/tests/integration.test.ts
CONVEY_REQUIRE_AUTH=false CONVEY_ALLOW_UNSIGNED_WEBHOOKS=true bun run test:server:ci
```

Performance benchmarks (`bun run test:server:performance`) must never run against production services.

---

## Pre-Release Status & Security Posture

- **Pre-release schema policy:** Convey has not shipped `v1.0.0`. Schema updates edit canonical `CREATE` definitions directly; recreate disposable stores after baseline or queue-format changes ([schema policy](docs/operations/schema-baseline.md)). Backward compatibility starts at the first published release ([release management](docs/RELEASE_MANAGEMENT.md)).
- **Qualification scope:** Current hardening verification targets a single regional deployment with mock providers and focused offline contract suites (`Resend`, `Twilio`); 20 incomplete native adapters remain intentionally disabled until vendor-certified. See [verification results](docs/operations/hardening-verification.md) before production rollout.
- **Fail-closed webhooks:** Providers without native verifiers require a trusted ingress gateway signing exact request bytes with Convey's timestamped HMAC protocol; do not point unsigned vendor callbacks at the hardened API ([security contract](docs/security.md)).

### Operational References
- [Verified behavior & remaining work](docs/operations/hardening-verification.md)
- [Migration & rollback](docs/operations/hardening-migration.md)
- [Security boundaries](docs/security.md)
- [Provider implementation audit & disabled cohort](docs/provider-porting-matrix.md)
- [Budget enforcement & accounting](docs/operations/budget-enforcement.md)
- [Metrics & alert rules](docs/operations/metrics.md)
- [Queue topology](docs/queue-topology.md)
- [Provider catalog](docs/providers-reference.md)
