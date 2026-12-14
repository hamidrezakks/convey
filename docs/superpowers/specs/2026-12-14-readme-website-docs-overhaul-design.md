# Design Spec: GitHub README, Website Presentation & Multi-Language Docs Overhaul

**Date:** 2026-12-14  
**Status:** Draft — Pending User Spec Review  
**Approach:** Approach A — Unified "Hook → Compare → Prove → Build" Overhaul  
**Primary Audience:** Engineers first, technical decision-makers second  
**Scope:**
- Root repository landing page: `README.md`
- Website landing page & chrome: `apps/website/src/app/page.tsx`, `layout.tsx`, `globals.css`, `src/components/layout/*`, `src/components/landing/*`, and shared code presentation UI
- Website documentation & example library: `apps/website/content/docs/*`

---

## 1. Positioning, Voice & Honesty Guidelines

### 1.1 Narrative Spine
Every surface (`README.md`, `apps/website` landing page, and `apps/website/content/docs`) follows a unified engineering arc:

1. **Hook with outcome + runnable code:** Lead immediately with what Convey replaces and lets engineers ship—one self-hosted API for Email, SMS, WhatsApp, Push, and Chat with transactional outbox durability, AES-256-GCM PII encryption, automatic failover, and zero per-message SaaS markup—backed by copy-paste code and a 30-second zero-dependency simulator (`bun run mock:gateway`).
2. **Contrast against real alternatives:** Explicitly compare **DIY Provider Glue** vs. **Managed Notification SaaS** vs. **Convey (Self-Hosted)** so technical buyers and engineers see *why* Convey exists.
3. **Prove with architecture & reproducible measurements:** Present the ingestion-to-receipt pipeline, security boundaries, readiness gates, and measured local benchmarks cleanly.
4. **Enable fast adoption:** Provide complete, contract-verified multi-language examples (`cURL`, `TypeScript`, `Python`, `Go`) across every supported channel and operational workflow.

### 1.2 Confident Transparency Rules
Convey must remain **100% factually accurate** while stopping the current pattern of burying the headline under defensive caveats:

- **Frame rigor as strength, not an apology:** Pre-release status, readiness-gated provider cohorts (20 incomplete native adapters explicitly disabled until contract-certified), single-region mock qualification, and `HTTP 202 = durable acceptance, not recipient delivery` are stated accurately and concisely in dedicated status/methodology blocks and clean badges rather than dominating hero paragraphs.
- **No fabricated claims:** Do not invent SLA guarantees, multi-region active-active failover proofs, or live vendor certification where only mock/offline contract suites exist.
- **Accurate modeled savings:** Keep the interactive WhatsApp 24-hour service-window calculator explicitly labeled as modeled estimates subject to vendor fee verification and `sessionOptimization.enabled`.

### 1.3 Three-Way Category Comparison Matrix
Used consistently across `README.md` and the new website `ComparisonSection`:

| Capability | DIY Provider Glue | Managed Notification SaaS | Convey (Self-Hosted) |
| --- | --- | --- | --- |
| **Ingestion & Idempotency** | Ad-hoc DB inserts & race-prone retries | Vendor black-box queue | 1-RTT Redis `SET NX` (owner-token guarded) + 1 PostgreSQL 18 outbox tx (`HTTP 202`) |
| **PII & Credential Control** | Plaintext columns & scattered `.env` keys | Customer handles & payloads leave your VPC | AES-256-GCM + HKDF envelope encryption, masked PII outside `_encryptedEnvelope`, key rotation |
| **Per-Message Economics** | Direct vendor fees + ongoing glue upkeep | Per-notification SaaS markup on every send | Direct vendor pricing + opt-in 24h WhatsApp session conversion |
| **Failover & Failure Recovery** | Hand-rolled scripts & manual DB edits | Basic channel retries; limited payload mutation | Declarative `fallback.rules` & `cascade`, circuit breakers, mutated DLQ replay + `dryRun` |
| **Recipient Address Resolution** | Repeated joins across microservices | Mandatory contact sync to vendor cloud | Optional stateless Go Gateway (`userId` lookup in batched 100→1 calls) |
| **Scaling & Multi-Tenant Ops** | Monolith workers sharing one queue | Shared multi-tenant noisy neighbors | `CONVEY_ROLE` (`api` / `worker` / `all`) split, 16-shard Murmur32v3 outbox, DRR fairness, Prometheus metrics |

---

## 2. GitHub `README.md` Architecture

Rewrite `/README.md` from a status-first operational memo into a scannable, high-conviction developer entry point structured in 8 clear sections:

1. **Header & Pitch Block**
   - Project title (`Convey`), concise tagline, stack/runtime badges (`Bun 1.4.5`, `Hono + Zod v4`, `PostgreSQL 18`, `BullMQ`, `Go Gateway`, `TS / Python / Go SDKs`, `Pre-release`), and navigation links (`Website`, `Docs`, `Quickstart`, `Examples`).
   - 3-line pitch explaining what Convey does and what ships in the monorepo (HTTP API/workers, Go recipient gateway, React operator console, inbox/preferences plugins, and 3 client SDKs).
2. **Try It in 30 Seconds (Zero-Dependency Simulator)**
   - Immediate runnable commands (`bun run mock:gateway` + `curl` sending a multi-channel notification by `userId`) and the expected `202 Accepted` opaque `msg_<ULID>` response so evaluators get hands-on proof before setting up PostgreSQL or Redis.
3. **Why Convey?**
   - The 3-way comparison table (**DIY Glue** vs. **Managed SaaS** vs. **Convey**) plus 6 tight capability highlights (Transactional Outbox, Zero-Trust Encryption & Masked PII, Multi-Channel Fallback & Cascade, Stateless Go Gateway, Mutated DLQ Replay with Dry-Run, Opt-in WhatsApp 24h Session Optimization).
4. **Architecture at a Glance**
   - GitHub-rendered **Mermaid flowchart** tracing:
     - Caller / SDKs (`TypeScript`, `Python`, `Go`, `REST`) → Optional Go Recipient Gateway (`100→1` customer lookup batching) → Hono + Zod v4 API (`SET NX` owner-token idempotency + AES-256-GCM + single PostgreSQL 18 message/outbox transaction → `202 Accepted`) → 16-shard Murmur32v3 Outbox Relay (`FOR UPDATE SKIP LOCKED` + `addBulk` webhooks) → BullMQ (`<=30m`) & PostgreSQL Promoter (`>30m`) + DRR Scheduler → Provider Adapters & Stepped Circuit Breakers → Signed Webhooks (`X-Convey-Signature`), DLQ Mutated Replay, and Operator Console / `@convey/plugins`.
5. **Code Examples (Right in the README)**
   - 4 concise, contract-verified snippets linking directly to the full multi-language docs:
     - **TypeScript (`@convey/sdk`):** Idempotent critical SMS OTP.
     - **cURL:** Declarative WhatsApp → SMS `fallback.rules` payload.
     - **Python (`convey-sdk`):** Transactional email dispatch.
     - **Go (`packages/sdk-go`):** Typed send + raw-body `VerifyWebhookSignature` receiver.
6. **Monorepo Packages & Apps**
   - Clean directory table covering `apps/server`, `apps/gateway`, `apps/web`, `apps/plugins`, `apps/mock-server`, `apps/website`, `packages/sdk`, `packages/sdk-py`, and `packages/sdk-go`.
7. **Full Local Setup, Console Provisioning & Docker Evaluation**
   - Step-by-step instructions preserving every verified command from the existing README:
     - `.bun-version` (`1.4.5`), PostgreSQL 18, Redis/DragonflyDB, `bun install --frozen-lockfile`, `bun run db:migrate`, `bun run dev:server`.
     - Tenant SQL provisioning (`INSERT INTO tenants ...`) and `bun apps/server/scripts/create-api-key.ts` for both `application DEVELOPER tenant production` and `operator ORG_ADMIN platform production` keys.
     - `bun run dev:plugins`, `bun run dev:web`, `CONVEY_REQUIRE_AUTH=false` dev-only note, `CONVEY_ROLE` (`api` / `worker` / `all`) scaling note, and Docker/Compose guide links (`docs/deployment-docker.md`, `apps/gateway/USAGE.md`, `docs/deployment-website.md`).
8. **Validation, Pre-Release Posture & Operational References**
   - Exact validation commands (`bun run biome:check`, `bun run typecheck`, `bun run test:web`, `bun run test:sdks`, `CONVEY_REQUIRE_AUTH=true bun test apps/server/tests/hardening`, `packages/sdk/tests/integration.test.ts`, `test:server:ci`, `test:server:performance`).
   - Consolidated, factual **Pre-release Status & Security Boundaries** summary (canonical schema policy, fail-closed webhook ingress, readiness-gated provider catalog, single-region mock qualification, `RELEASE_MANAGEMENT.md` policy) + links to all `docs/operations/*` documents.

---

## 3. Website Landing Page Presentation & Component Architecture (`apps/website`)

Retain the Next.js 16 + Tailwind CSS v4 + Fumadocs stack and `#070b12` dark technical palette (`Outfit` display, `Inter` body, `JetBrains Mono` code), upgrading visual polish, syntax-tinted code blocks, and section flow.

### 3.1 Page Flow (`apps/website/src/app/page.tsx`)
Reordered to maximize persuasion before deep technical verification:

```
Navbar
  → HeroSection            (Outcome hook + 5-tab live terminal + 4-metric architectural strip)
  → ComparisonSection      (NEW: Pain->Solution cards + DIY vs SaaS vs Convey table, #why-convey)
  → OmnichannelPlayground  (Direct vs Go Gateway interactive builder + 1-click scenario presets, #playground)
  → CodeRecipesSection     (UPGRADED: 8 real-world recipes across TS / Python / Go / cURL, #recipes)
  → ArchitectureVisualizer (UPGRADED: Connected pipeline flow + 6-stage inspector, #architecture)
  → WhatsAppRoiCalculator  (24h session savings estimator)
  → ProviderMatrixSection  (Readiness-gated adapter registry & filterable catalog, #providers)
  → BenchmarkSection       (Measured server acceptance + Go Gateway benchmarks, #benchmarks)
  → FeatureGrid            (UPGRADED: 8 core capability cards incl. CONVEY_ROLE & Plugins)
  → FinalCtaSection        (NEW: Copyable 30s tryout + docs/examples/GitHub CTAs)
→ Footer
```

### 3.2 Component Specifications

#### A. Shared Syntax-Tinted Code Presentation (`apps/website/src/components/ui/CodeBlock.tsx` — New)
- Lightweight, dependency-free tokenizer/renderer for TypeScript, Python, Go, cURL/Shell, SQL, and JSON so terminal and recipe code blocks show crisp visual contrast (comments in muted slate, strings in emerald/cyan, keywords in sky/violet, numbers/HTTP statuses highlighted) rather than flat monochrome text.
- Preserves exact raw text for copy-to-clipboard buttons and keyboard accessibility.

#### B. `HeroSection.tsx`
- **Badge:** `Self-Hosted Communication Engine · Bun 1.4.5 · PG 18 · Go Gateway`
- **Headline:** `One Self-Hosted API for Every Customer Message.` / gradient span: `Own the Pipeline.`
- **Subcopy:** Concise value proposition covering Email, SMS, WhatsApp, Push, and Chat, `202` transactional outbox durability, AES-256-GCM PII encryption, automatic fallback, and optional Go Gateway `userId` resolution.
- **CTAs:** `Quickstart Guide` (`/docs/quickstart`), `Browse 4-Lang Examples` (`/docs/examples`), `Interactive Playground` (`#playground`).
- **5-Tab Terminal:** `TypeScript` (default), `cURL`, `Python`, `Go`, `30s Local` (`bun run mock:gateway`). Uses `CodeBlock` syntax tinting and one-click copy.
- **Bottom 4-Metric Proof Strip:**
  - `HTTP 202` — Transactional PG 18 Outbox (`1 Redis SET NX + 1 PG commit`)
  - `100 → 1` — Go Recipient Gateway (`Batched userId lookup with Sonic + Fiber`)
  - `AES-256-GCM` — Encrypted at Rest (`HKDF envelopes & masked metadata`)
  - `TS · Py · Go` — Typed SDKs + OpenAPI (`Canonical wire contract + Scalar UI`)

#### C. `ComparisonSection.tsx` (New, `id="why-convey"`)
- **Top 3-Card Pain → Solution Strip:**
  1. *No more fragile notification glue* — One durable outbox & idempotency contract instead of bespoke retry workers per vendor.
  2. *No per-message SaaS markup* — Pay vendors directly and cut WhatsApp template costs with opt-in 24h session conversion.
  3. *Zero third-party PII custody* — Keep handles, templates, and credentials inside your VPC with AES-256-GCM envelope encryption.
- **3-Column Comparison Matrix Table:** Responsive horizontal-scroll-safe table comparing `DIY Provider Glue`, `Managed Notification SaaS`, and `Convey (Self-Hosted)` across the 6 axes from Section 1.3, visually highlighting the Convey column.

#### D. `OmnichannelPlayground.tsx`
- Keep `Direct API` vs `Go Gateway (userId)` toggle, 5 channel tabs (`SMS`, `Email`, `WhatsApp`, `Slack`, `Push`), and 4 code tabs (`TypeScript`, `cURL`, `Python`, `Go`).
- Add **1-click Scenario Presets** above the form (`OTP Login`, `Order Shipped`, `Deploy Alert`, `User ID Fan-Out`) that populate realistic channel, priority, recipient/`userId`, subject, and body state immediately.
- Use `CodeBlock` for generated code and expand the simulated response preview to display the full JSON `202 Accepted` envelope alongside `traceparent` and pipeline path.

#### E. `CodeRecipesSection.tsx`
- Add **`Go`** as a first-class 4th language tab (`TypeScript`, `Python`, `Go`, `cURL`) alongside `TypeScript`, `cURL`, and `Python`.
- Expand from 6 to **8 production recipes**, each with endpoint badge, contract note, expected response shape, `Read Full Guide` deep-link into `/docs/*`, and `CodeBlock` rendering:
  1. **Idempotent Critical OTP** (`POST /v1/messages` → `/docs/examples#idempotent-otp`)
  2. **Send by `userId` (Go Gateway)** (`POST $GATEWAY_URL/v1/messages` → `/docs/gateway`)
  3. **WhatsApp → SMS Fallback** (`fallback.rules` → `/docs/cookbook#whatsapp-to-sms-fallback`)
  4. **Scheduled & Expiring Message** (`scheduledAt` + `expiresAt` → `/docs/cookbook#scheduled-and-expiring-messages`)
  5. **Bulk Campaign Dispatch (500/req)** (`POST /v1/messages/bulk` → `/docs/examples#bulk-dispatch`)
  6. **DLQ Mutated Replay & Dry-Run** (`POST /v1/dlq/replay-mutated` → `/docs/cookbook#dlq-inspection-and-mutated-replay`)
  7. **Signed Webhook Verification** (`X-Convey-Signature` → `/docs/webhooks#verify-the-signature-before-parsing`)
  8. **Inbox & RFC 8058 Preferences** (`@convey/plugins` → `/docs/plugins-examples`)

#### F. `ArchitectureVisualizer.tsx`
- Add a visual connected pipeline flow bar above/integrating the 6 stage buttons (`Caller / Go Gateway` → `SET NX` → `PG Outbox + AES-256-GCM` → `16-Shard Relay` → `BullMQ / PG Promoter` → `Providers + Webhooks`).
- Update stage descriptions and code snippets to accurately include:
  - Masked PII & stripped channel metadata outside `_encryptedEnvelope`
  - `CONVEY_ROLE` (`api` / `worker` / `all`) horizontal scaling split
  - Fail-closed signed webhook ingress (`POST /v1/webhooks/:provider`)

#### G. `WhatsAppRoiCalculator.tsx`, `ProviderMatrixSection.tsx`, `BenchmarkSection.tsx`, `FeatureGrid.tsx`
- **`WhatsAppRoiCalculator.tsx`:** Keep interactive sliders and bar visualization; tighten copy cleanly while retaining the accurate note on `sessionOptimization.enabled` and vendor fee verification.
- **`ProviderMatrixSection.tsx`:** Frame readiness gating as deliberate production safety (*"Readiness-Gated Adapter Registry — incomplete adapters remain disabled until verified against vendor contract suites"*), keeping the `Contract-tested` (Resend, Twilio) vs `Catalog` tiers accurate.
- **`BenchmarkSection.tsx`:** Keep exact measured numbers (`27.76 ms` burst p95, `91.41 ms` sustained p95, `14–15 ns / 0 B` route allowlist, `100→1` lookup burst `-53%` time, historical isolated micro-engine table) with clear *"Reproducible Methodology"* link to `/docs/benchmarks`.
- **`FeatureGrid.tsx`:** Expand from 6 to **8 capability cards**, adding:
  - **API & Worker Split (`CONVEY_ROLE`)** — Scale stateless HTTP ingestion and BullMQ/outbox workers independently with PostgreSQL advisory locks on maintenance jobs.
  - **Operator Console & Plugins** — React console plus optional Inbox feed/SSE and Preferences + RFC 8058 one-click unsubscribe APIs.

#### H. `FinalCtaSection.tsx` (New), `Navbar.tsx`, `Footer.tsx`, `layout.tsx`
- **`FinalCtaSection.tsx`:** High-contrast closing band featuring a copyable `bun run mock:gateway` tryout pill, primary buttons (`Start Quickstart`, `Explore Docs Examples`, `Star on GitHub`), and a compact pre-release qualification summary.
- **`Navbar.tsx`:** Update desktop & mobile nav links to `Docs` (`/docs`), `Why Convey` (`#why-convey`), `Playground` (`#playground`), `Recipes` (`#recipes`), `Architecture` (`#architecture`), `Providers` (`#providers`), and `Benchmarks` (`#benchmarks`).
- **`Footer.tsx` & `layout.tsx`:** Update footer links to include `Channel Examples` (`/docs/channel-examples`), `Integration Cookbook` (`/docs/cookbook`), and `Inbox & Preferences Plugins` (`/docs/plugins-examples`), and refresh metadata copy in `layout.tsx`.

---

## 4. Documentation Multi-Language Example Library (`apps/website/content/docs/`)

All existing doc URLs remain intact. Under `apps/website/content/docs/meta.json`, reorganize the example section as:

```json
{
  "title": "Documentation",
  "pages": [
    "index",
    "---Getting Started---",
    "quickstart",
    "architecture",
    "configuration",
    "---Examples & Recipes---",
    "examples",
    "channel-examples",
    "cookbook",
    "plugins-examples",
    "---API & Integrations---",
    "api-reference",
    "gateway",
    "webhooks",
    "providers",
    "sdks",
    "---Operations & Scale---",
    "deployment",
    "benchmarks"
  ]
}
```

Every example page uses Fumadocs `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>` with **complete, copy-pasteable code** and **expected response JSON** (zero partial JSON fragments).

### 4.1 Page-by-Page Breakdown

1. **`index.mdx`** — Sharpened, outcome-first introduction linking clearly to Core Building Blocks and the expanded Docs & Examples cards (`examples`, `channel-examples`, `cookbook`, `plugins-examples`, `gateway`, `webhooks`, `providers`, `sdks`, `benchmarks`).
2. **`quickstart.mdx`** — Tightened prose with clearer progression from the 30-second simulator (`bun run mock:gateway`) → local server + tenant/API-key provisioning → first `202` message + status check → operator console.
3. **`examples.mdx`** — Core Examples Hub (4-language tabs on each):
   - Send by `userId` via Go Gateway (single & multi-channel)
   - Idempotent Critical OTP + handling `409 IDEMPOTENCY_CONFLICT`
   - Transactional Email + Inline Template Preview (`POST /v1/messages/templates/preview`)
   - Bulk Dispatch (1–500 messages via `POST /v1/messages/bulk` + iterating `items[]` for partial validation/conflict status)
   - Inspect Delivery State, Timeline & Waterfall Trace (`GET /v1/messages/:id?include=timeline`, `/timeline`, `/trace`)
4. **`channel-examples.mdx` (New)** — Dedicated per-channel wire + SDK reference with 4-language tabs for all 7 wire channels:
   - **Email** (`recipients.email`, `subject`, `html`, `text`, optional `render`)
   - **SMS** (`recipients.phone` E.164, `content.text`)
   - **WhatsApp** (`recipients.whatsapp`, `template`, `language`, `variables`, plus plain `text` and opt-in 24h session note)
   - **Firebase Cloud Messaging (`fcm`)** (`recipients.fcmTokens`, `title`, `body`, string-valued `data`)
   - **Apple Push (`apns`)** (`recipients.apnsTokens`, `title`, `body`, `badge`, `sound`, `data`)
   - **Slack** (`recipients.slack.channelId`, `text`, Block Kit `blocks`)
   - **Telegram** (`recipients.telegramChatId`, `text`, `parseMode: 'HTML' | 'MarkdownV2'`)
   - **Multi-Channel Fan-Out** (Email + Push + Slack in a single request)
5. **`cookbook.mdx` (Upgraded)** — Full runnable workflows in 4-language tabs (replacing all old partial JSON snippets):
   - **WhatsApp → SMS Fallback** (`fallback.rules` triggering on `event: "failed"`)
   - **Multi-Channel Cascade Escalation** (`cascade: { enabled: true, steps: [...], cancelOnEvent: ["DELIVERED", "OPENED"] }`)
   - **Scheduled & Expiring Messages** (`scheduledAt` + `expiresAt`, noting `<=30m` BullMQ vs `>30m` PostgreSQL promoter)
   - **Batch Context Lifecycle** (`POST /v1/batches`, pause, resume, cancel)
   - **DLQ Inspection & Mutated Replay** (`GET /v1/dlq`, `POST /v1/dlq/replay-mutated` with `dryRun: true` then `dryRun: false`, automatic AES-256-GCM re-encryption)
   - **Suppressions & Sandbox Isolation** (`POST /v1/suppressions`, `X-Convey-Sandbox: true`, `GET /v1/sandbox/messages`)
   - **Provider Registration** (`POST /v1/admin/providers/register` with Resend, Twilio, and WhatsApp Business shapes)
6. **`plugins-examples.mdx` (New)** — Complete examples for `@convey/plugins` (`http://localhost:3001`):
   - **In-App Notification Inbox** (`/api/v1/plugins/inbox`): create notification (`POST /`), fetch paginated/unread feed (`GET /:recipientId?tenantId=...&unreadOnly=true`), mark read (`PATCH /:recipientId/read`), mark all read (`PATCH /:recipientId/read-all`), archive (`PATCH /:recipientId/archive`).
   - **Preferences & RFC 8058 One-Click Unsubscribe** (`/api/v1/plugins/preferences`): create/list topics (`POST`/`GET /topics`), upsert recipient preferences & quiet hours (`PUT /:recipientId`), pre-dispatch check (`POST /check`), and RFC 8058 unsubscribe (`GET`/`POST /unsubscribe`).
7. **`webhooks.mdx` (Expanded)** — Keep all existing signature, retry, and inbound provider details; expand verification with complete 4-framework raw-body HMAC-SHA256 receiver examples:
   - TypeScript (Web Fetch / Hono / Next.js Route Handler using `verifyWebhookSignature` from `@convey/sdk`)
   - Node.js / Express (`express.raw({ type: 'application/json' })`)
   - Python / FastAPI (reading `await request.body()` + constant-time `hmac.compare_digest`)
   - Go / `net/http` (using `convey.VerifyWebhookSignature` + unmarshaling `{ event, timestamp, data }`)

---

## 5. Verified Wire & SDK Contract Reference

All examples across `README.md`, `apps/website` components, and `content/docs/*.mdx` must adhere strictly to the verified source contracts:

1. **Canonical Wire Send Schema (`apps/server/src/modules/messaging/messaging.types.ts`):**
   - Required top-level fields on `POST /v1/messages`: `idempotencyKey` (in JSON body), `userId`, `team` (must match the authenticated key's team), `category`, two-letter `country`, `recipients`, and nonempty `channels`.
   - Wire `priority` values: `critical`, `transactional`, `normal`, `marketing` (default `normal`).
   - Wire `channel` values: `email`, `sms`, `whatsapp`, `telegram`, `slack`, `fcm`, `apns`.
   - `fallback` uses `{ rules: [{ when: { channel, event, afterSeconds? }, send: [{ channel, content? }] }] }` where `event` is `failed | not_delivered | not_read`.
   - `cascade` uses `{ enabled?, steps: [{ channel, providerId?, content?, waitForReceiptMs?, condition?, triggerOn? }], cancelOnEvent? }`.
   - **Forbidden legacy fields:** Never use removed fields such as `routing.strategy`, `fallbackChain`, or body-level `isSandbox` on `POST /v1/messages`. Sandbox scope comes from key scope or `X-Convey-Sandbox: true`.
   - **Bulk endpoint:** `POST /v1/messages/bulk` accepts `{ messages: [...] }` (1–500 items) and returns `{ total, items: [{ index, statusCode, body }] }`.

2. **SDK Normalization vs. Direct Wire Calls (`packages/sdk`, `packages/sdk-py`, `packages/sdk-go`):**
   - **TypeScript (`@convey/sdk`):** `Channel.EMAIL|SMS|WHATSAPP|PUSH|SLACK|TELEGRAM` and `MessagePriority.CRITICAL|HIGH|DEFAULT|LOW` work for ergonomic single-channel sends (`convey.messages.send({ channel, recipient, priority, idempotencyKey, content, ... })`), and `send(...)` also passes through raw `channels` + `recipients` when both are supplied (including `fallback`, `cascade`, `scheduledAt`). Note that `Channel.APNS` is not in the TS `Channel` enum, so APNs examples use raw `channels`/`recipients` or `fetch`.
   - **Python (`convey-sdk`):** `Convey` / `AsyncConvey` accept ergonomic parameters (`channel=Channel.SMS`, `recipient=...`, `idempotency_key=...`) or raw `channels`/`recipients` dicts. Note `Client` snake_case fields (`idempotency_key`, `user_id`, `scheduled_at`) and response attributes (`message_id`, `state`).
   - **Go (`packages/sdk-go`):** `convey.NewClient(apiKey, convey.WithBaseURL(...), convey.WithTeamID(...))` exposes `client.Messages.Send(ctx, convey.SendMessageRequest{...})`. `MessageAcceptedResponse` exposes `.MessageID` and `.State`.
   - **Gateway, Plugins & Raw Endpoints:** Since Go Gateway omits `recipients` (`userId` only) and `@convey/plugins` lives on a separate origin (`/api/v1/plugins/...`, port `3001`), examples for Go Gateway, Plugins, and endpoints not covered identically across all 3 SDKs use clean native HTTP clients (`fetch`, `requests`/`httpx`, `net/http`) alongside SDK helpers (`verifyWebhookSignature` / `VerifyWebhookSignature`) where appropriate.

3. **Webhook & Plugin Contracts (`apps/plugins/src/modules/`):**
   - **Customer Webhooks:** Header `X-Convey-Signature: t=<unix-seconds>,v1=<hex-hmac>` signs `${timestamp}.${rawBody}` with HMAC-SHA256. Delivered JSON envelope is `{ event, timestamp, data }` (use `VerifyWebhookSignature` + `json.Unmarshal` in Go rather than `ConstructWebhookEvent`, because `ConveyWebhookEvent` currently models `id`/`type` rather than `event`).
   - **Inbox Routes (`/api/v1/plugins/inbox`):** `POST /`, `GET /:recipientId`, `PATCH /:recipientId/read`, `PATCH /:recipientId/read-all`, `PATCH /:recipientId/archive` (all scoped by `tenantId` + authenticated key's `team`).
   - **Preferences Routes (`/api/v1/plugins/preferences`):** `POST /topics`, `GET /topics`, `POST /check`, `GET`/`POST /unsubscribe`, `GET /:recipientId`, `PUT /:recipientId`.

---

## 6. Verification Plan

After implementation:
1. **Contract Audit:** Cross-check every endpoint, header, field name, enum value, and response field in `README.md`, `apps/website/src/components/**`, and `apps/website/content/docs/**` against `apps/server/src`, `apps/plugins/src`, `apps/gateway`, and `packages/sdk*`.
2. **Website & MDX Build:** Run `bun run --cwd apps/website build` to confirm Next.js 16 + Fumadocs MDX compilation, TypeScript types, and all component imports succeed cleanly.
3. **Workspace Typecheck & Lint:** Run `bun run typecheck` and `bun run biome:check` (formatting with `bun run biome:format` if needed).
4. **Website Extraction Tests (if applicable):** Run `python3 -m unittest scripts/tests/test_extract_website.py` to confirm website content changes do not break repository scripts.
5. **Interactive UI & Responsive Check:** Verify landing page sections, dark contrast, 4-language tabs, copy buttons, scenario presets, and docs sidebar navigation on desktop and mobile viewports.
