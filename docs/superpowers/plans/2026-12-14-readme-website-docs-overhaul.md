# README, Website Presentation & Multi-Language Docs Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overhaul Convey's GitHub `README.md`, `apps/website` landing page presentation, and `apps/website/content/docs` multi-language example library around one unified "Hook → Compare → Prove → Build" engineering narrative.

**Architecture:** Introduce a dependency-free syntax tokenizer (`syntax-highlight.ts`) and `CodeBlock.tsx` component; rewrite `README.md` with a 30-second simulator tryout, 3-way comparison, Mermaid diagram, and contract-verified examples; reorder and upgrade `apps/website` landing components (adding `ComparisonSection` and `FinalCtaSection`, upgrading `HeroSection`, `OmnichannelPlayground`, `CodeRecipesSection`, `ArchitectureVisualizer`, `FeatureGrid`, `Navbar`, `Footer`); expand `apps/website/content/docs` into a 4-language (`cURL`, `TypeScript`, `Python`, `Go`) example library with new `channel-examples.mdx` and `plugins-examples.mdx` pages.

**Tech Stack:** Next.js 16.5, React 19, Tailwind CSS v4, Fumadocs (`fumadocs-ui`, `fumadocs-mdx`), Bun 1.4.5, Biome, TypeScript 7.

**Spec:** `docs/superpowers/specs/2026-12-14-readme-website-docs-overhaul-design.md`

---

## Global Constraints

- Maintain 100% factual accuracy: Convey is pre-release; `HTTP 202` means durable acceptance, not recipient delivery; current qualification targets one regional deployment with mock providers; 20 incomplete native adapters remain disabled until contract-certified; opt-in WhatsApp 24h session savings are modeled estimates.
- Frame engineering rigor with confidence rather than cluttering headlines or hero paragraphs with defensive caveats; consolidate status, limits, and qualification pointers cleanly.
- Zero forbidden legacy fields in any example: never emit `routing.strategy`, `fallbackChain`, or body-level `isSandbox` on `POST /v1/messages`.
- Canonical wire fields on `POST /v1/messages`: required `idempotencyKey` (in JSON body), `userId`, `team` (must match API key team), `category`, two-letter `country`, `recipients`, and nonempty `channels`; wire `priority` is `critical | transactional | normal | marketing`; wire `channel` is `email | sms | whatsapp | telegram | slack | fcm | apns`.
- Webhook signature format: `X-Convey-Signature: t=<unix-seconds>,v1=<hex-hmac>` signs `${timestamp}.${rawBody}` (HMAC-SHA256); wire envelope is `{ event, timestamp, data }`. Use `verifyWebhookSignature` in TypeScript and `convey.VerifyWebhookSignature` + `json.Unmarshal` in Go (do NOT use `ConstructWebhookEvent` until Go SDK `ConveyWebhookEvent` matches `{ event, timestamp, data }`).
- Plugin endpoints run on `@convey/plugins` (`http://localhost:3001`) under `/api/v1/plugins/inbox` and `/api/v1/plugins/preferences`.
- Preserve all existing `/docs/*` routes (`index`, `quickstart`, `architecture`, `configuration`, `examples`, `cookbook`, `api-reference`, `gateway`, `webhooks`, `providers`, `sdks`, `deployment`, `benchmarks`).
- Unstaged pre-existing modifications in `apps/website/` may exist in the working tree; in every commit step, stage **only** the explicit file paths listed in that task (`git add <files>` — never `git add -A` or `git add .`).

---

## File Structure

| File | Action | Responsibility |
| --- | --- | --- |
| `apps/website/src/lib/syntax-highlight.ts` | Create | Dependency-free tokenizer (`ts`, `py`, `go`, `bash`, `json`, `sql`) returning exact round-trippable `HighlightToken[]` |
| `apps/website/src/lib/syntax-highlight.test.ts` | Create | Unit tests verifying lossless tokenization and token classification across all 6 languages |
| `apps/website/src/components/ui/CodeBlock.tsx` | Create | Accessible syntax-tinted `<pre><code>` renderer consuming `tokenizeCode` |
| `README.md` | Modify | High-conviction GitHub landing page (30s tryout, 3-way comparison, Mermaid diagram, 4 examples, setup, validation, consolidated status) |
| `apps/website/src/components/landing/HeroSection.tsx` | Modify | Outcome-first hero, 5-tab terminal (`TypeScript`, `cURL`, `Python`, `Go`, `30s Local`), 4-metric architectural proof strip |
| `apps/website/src/components/landing/ComparisonSection.tsx` | Create | `#why-convey` 3-card Pain→Solution strip + DIY vs. Managed SaaS vs. Convey table |
| `apps/website/src/components/landing/FinalCtaSection.tsx` | Create | Closing CTA banner with copyable `bun run mock:gateway` command and docs/examples/GitHub links |
| `apps/website/src/components/landing/OmnichannelPlayground.tsx` | Modify | Direct vs Go Gateway interactive builder with 4 one-click scenario presets and enriched `202` JSON preview |
| `apps/website/src/components/landing/CodeRecipesSection.tsx` | Modify | 8 production recipes across 4 language tabs (`TypeScript`, `Python`, `Go`, `cURL`) |
| `apps/website/src/components/landing/ArchitectureVisualizer.tsx` | Modify | Connected horizontal pipeline bar + updated 6-stage details (`_encryptedEnvelope`, `CONVEY_ROLE`, fail-closed webhooks) |
| `apps/website/src/components/landing/WhatsAppRoiCalculator.tsx` | Modify | Tightened copy while keeping exact estimate disclaimers |
| `apps/website/src/components/landing/ProviderMatrixSection.tsx` | Modify | Framing readiness-gated adapter registry as intentional production safety |
| `apps/website/src/components/landing/BenchmarkSection.tsx` | Modify | Crisp presentation of measured local server acceptance & Go Gateway benchmarks |
| `apps/website/src/components/landing/FeatureGrid.tsx` | Modify | Expanded 8 capability cards adding `CONVEY_ROLE` scaling & Operator Console/Plugins |
| `apps/website/src/components/layout/Navbar.tsx` | Modify | Updated desktop & mobile anchors (`Docs`, `Why Convey`, `Playground`, `Recipes`, `Architecture`, `Providers`, `Benchmarks`) |
| `apps/website/src/components/layout/Footer.tsx` | Modify | Updated docs links including new Channel Examples, Cookbook, and Plugins Examples pages |
| `apps/website/src/app/layout.tsx` | Modify | Refreshed metadata description |
| `apps/website/src/app/page.tsx` | Modify | Reordered section composition (`Hero` → `Comparison` → `Playground` → `Recipes` → `Architecture` → `WhatsAppROI` → `Providers` → `Benchmarks` → `Features` → `FinalCta`) |
| `apps/website/content/docs/meta.json` | Modify | Updated sidebar IA adding `channel-examples` and `plugins-examples` under `---Examples & Recipes---` |
| `apps/website/content/docs/index.mdx` | Modify | Outcome-first docs intro with cards linking to all example pages |
| `apps/website/content/docs/quickstart.mdx` | Modify | Tightened quickstart intro keeping every operational command intact |
| `apps/website/content/docs/examples.mdx` | Modify | 5 core 4-language (`cURL`, `TypeScript`, `Python`, `Go`) examples with expected responses |
| `apps/website/content/docs/channel-examples.mdx` | Create | Complete 4-language payloads & expected `202` responses for all 7 wire channels + Multi-Channel Fan-Out |
| `apps/website/content/docs/cookbook.mdx` | Modify | 7 complete runnable 4-language workflow recipes (no partial JSON fragments) |
| `apps/website/content/docs/plugins-examples.mdx` | Create | `@convey/plugins` Inbox & Preferences + RFC 8058 unsubscribe examples in 4 languages |
| `apps/website/content/docs/webhooks.mdx` | Modify | Expanded 4-framework raw-body HMAC-SHA256 verification receivers (TS/Web Fetch, Express, Python FastAPI, Go `net/http`) |

---

### Task 1: Syntax Highlighting Utility & `CodeBlock` UI Component (TDD)

**Files:**
- Create: `apps/website/src/lib/syntax-highlight.ts`
- Create: `apps/website/src/lib/syntax-highlight.test.ts`
- Create: `apps/website/src/components/ui/CodeBlock.tsx`

**Interfaces:**
- Produces in `apps/website/src/lib/syntax-highlight.ts`:
  - `export type CodeLanguage = 'ts' | 'py' | 'go' | 'bash' | 'json' | 'sql';`
  - `export type TokenType = 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'key';`
  - `export interface HighlightToken { type: TokenType; value: string; }`
  - `export function tokenizeCode(code: string, lang: CodeLanguage): HighlightToken[]`
- Produces in `apps/website/src/components/ui/CodeBlock.tsx`:
  - `export interface CodeBlockProps { code: string; lang: CodeLanguage; className?: string; }`
  - `export function CodeBlock({ code, lang, className }: CodeBlockProps)`

- [ ] **Step 1: Write the failing unit test**

Create `apps/website/src/lib/syntax-highlight.test.ts`:

```ts
import { describe, expect, it } from 'bun:test';
import { type CodeLanguage, tokenizeCode } from './syntax-highlight';

describe('tokenizeCode', () => {
  it('returns empty array for empty input', () => {
    expect(tokenizeCode('', 'ts')).toEqual([]);
  });

  it('losslessly reconstructs original source across every supported language', () => {
    const samples: Array<{ lang: CodeLanguage; code: string }> = [
      {
        lang: 'ts',
        code: `// OTP challenge\nimport { Convey } from '@convey/sdk';\nconst ttl = 86400;\nawait client.messages.send({ team: 'orders' });`,
      },
      {
        lang: 'py',
        code: `# Python SDK\nfrom convey import Convey\nres = client.messages.send(country="US", count=2)`,
      },
      {
        lang: 'go',
        code: `// Go SDK\npackage main\nfunc main() {\n\tstatus := 202\n\tmsg := "accepted"\n}`,
      },
      {
        lang: 'bash',
        code: `# 30-second simulator\ncurl -X POST http://localhost:3000/v1/messages \\\n  -H "Authorization: Bearer $CONVEY_API_KEY" \\\n  -d '{"team": "orders"}'`,
      },
      {
        lang: 'json',
        code: `{\n  "messageId": "msg_01J0N7",\n  "total": 2,\n  "dryRun": true\n}`,
      },
      {
        lang: 'sql',
        code: `-- Local tenant\nINSERT INTO tenants (id, status) VALUES ('local-tenant', 'active');`,
      },
    ];

    for (const sample of samples) {
      const tokens = tokenizeCode(sample.code, sample.lang);
      const rebuilt = tokens.map((t) => t.value).join('');
      expect(rebuilt).toBe(sample.code);
      expect(tokens.some((t) => t.type !== 'plain')).toBe(true);
    }
  });

  it('classifies comments, strings, keywords, numbers, and json keys accurately', () => {
    const jsonTokens = tokenizeCode('{"state": "accepted", "total": 2}', 'json');
    expect(jsonTokens.find((t) => t.value === '"state"')?.type).toBe('key');
    expect(jsonTokens.find((t) => t.value === '"accepted"')?.type).toBe('string');
    expect(jsonTokens.find((t) => t.value === '2')?.type).toBe('number');

    const tsTokens = tokenizeCode('// comment\nconst ok = true;', 'ts');
    expect(tsTokens.find((t) => t.value === '// comment')?.type).toBe('comment');
    expect(tsTokens.find((t) => t.value === 'const')?.type).toBe('keyword');
    expect(tsTokens.find((t) => t.value === 'true')?.type).toBe('keyword');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test apps/website/src/lib/syntax-highlight.test.ts`
Expected: FAIL with module not found (`Cannot find module './syntax-highlight'`).

- [ ] **Step 3: Implement `syntax-highlight.ts` and `CodeBlock.tsx`**

Create `apps/website/src/lib/syntax-highlight.ts`:

```ts
export type CodeLanguage = 'ts' | 'py' | 'go' | 'bash' | 'json' | 'sql';
export type TokenType = 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'key';

export interface HighlightToken {
  type: TokenType;
  value: string;
}

const KEYWORDS: Record<CodeLanguage, Set<string>> = {
  ts: new Set([
    'import',
    'from',
    'export',
    'const',
    'let',
    'async',
    'await',
    'function',
    'return',
    'if',
    'else',
    'for',
    'of',
    'new',
    'type',
    'as',
    'throw',
    'true',
    'false',
    'null',
    'undefined',
  ]),
  py: new Set([
    'import',
    'from',
    'as',
    'def',
    'async',
    'await',
    'return',
    'if',
    'elif',
    'else',
    'for',
    'in',
    'not',
    'and',
    'or',
    'raise',
    'True',
    'False',
    'None',
  ]),
  go: new Set([
    'package',
    'import',
    'func',
    'return',
    'if',
    'else',
    'for',
    'range',
    'var',
    'const',
    'type',
    'struct',
    'interface',
    'nil',
    'true',
    'false',
    'defer',
  ]),
  bash: new Set(['curl', 'export', 'bun', 'go', 'python', 'docker', 'cd', 'cp', 'echo']),
  json: new Set(['true', 'false', 'null']),
  sql: new Set(['SELECT', 'FROM', 'WHERE', 'ORDER', 'BY', 'ASC', 'DESC', 'LIMIT', 'FOR', 'UPDATE', 'SKIP', 'LOCKED', 'BEGIN', 'COMMIT', 'INSERT', 'INTO', 'VALUES', 'AND', 'OR', 'begin', 'commit']),
};

function getCommentPrefix(lang: CodeLanguage): string {
  if (lang === 'py' || lang === 'bash') return '#';
  if (lang === 'sql') return '--';
  if (lang === 'json') return '';
  return '//';
}

export function tokenizeCode(code: string, lang: CodeLanguage): HighlightToken[] {
  if (!code) return [];

  const tokens: HighlightToken[] = [];
  const commentPrefix = getCommentPrefix(lang);
  const keywordSet = KEYWORDS[lang];
  let i = 0;

  const push = (type: TokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < code.length) {
    // Line comments
    if (commentPrefix && code.startsWith(commentPrefix, i)) {
      const prevChar = i > 0 ? code[i - 1] : '\n';
      if (commentPrefix !== '#' || prevChar === '\n' || /\s/.test(prevChar)) {
        const end = code.indexOf('\n', i);
        const sliceEnd = end === -1 ? code.length : end;
        push('comment', code.slice(i, sliceEnd));
        i = sliceEnd;
        continue;
      }
    }

    // Quoted strings (single, double, backtick)
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === '\\' && j + 1 < code.length) {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        if (quote !== '`' && code[j] === '\n') {
          break;
        }
        j++;
      }
      const raw = code.slice(i, j);
      let k = j;
      while (k < code.length && (code[k] === ' ' || code[k] === '\t')) k++;
      const isKey = quote === '"' && code[k] === ':';
      push(isKey ? 'key' : 'string', raw);
      i = j;
      continue;
    }

    // Identifiers and keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$-]/.test(code[j])) j++;
      const word = code.slice(i, j);
      if (keywordSet.has(word)) {
        push('keyword', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    // Numeric literals
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < code.length && /[0-9._]/.test(code[j])) j++;
      push('number', code.slice(i, j));
      i = j;
      continue;
    }

    push('plain', ch);
    i++;
  }

  return tokens;
}
```

Create `apps/website/src/components/ui/CodeBlock.tsx`:

```tsx
import { cn } from '../../lib/utils';
import { type CodeLanguage, type TokenType, tokenizeCode } from '../../lib/syntax-highlight';

export interface CodeBlockProps {
  code: string;
  lang: CodeLanguage;
  className?: string;
}

const TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-slate-200',
  comment: 'text-slate-500 italic',
  string: 'text-emerald-300',
  keyword: 'text-sky-400 font-medium',
  number: 'text-amber-300',
  key: 'text-cyan-300',
};

export function CodeBlock({ code, lang, className }: CodeBlockProps) {
  const tokens = tokenizeCode(code, lang);

  return (
    <pre className={cn('text-[11px] sm:text-xs font-mono leading-relaxed m-0', className)}>
      <code>
        {tokens.map((token, idx) => (
          <span key={`${idx}-${token.type}`} className={TOKEN_CLASSES[token.type]}>
            {token.value}
          </span>
        ))}
      </code>
    </pre>
  );
}
```

- [ ] **Step 4: Run test and Biome check to verify they pass**

Run:
```bash
bun test apps/website/src/lib/syntax-highlight.test.ts
bun run biome:check apps/website/src/lib/syntax-highlight.ts apps/website/src/lib/syntax-highlight.test.ts apps/website/src/components/ui/CodeBlock.tsx
```
Expected: All 3 unit tests pass; Biome reports 0 errors.

- [ ] **Step 5: Commit**

```bash
git add apps/website/src/lib/syntax-highlight.ts apps/website/src/lib/syntax-highlight.test.ts apps/website/src/components/ui/CodeBlock.tsx
git commit -m "feat(website): add lossless syntax highlighter and CodeBlock UI component"
```

---

### Task 2: Rewrite GitHub `README.md`

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes exact verified commands and contracts from `package.json`, `apps/server/src/modules/messaging/messaging.types.ts`, `packages/sdk`, `packages/sdk-py`, `packages/sdk-go`, and `docs/operations/*`.
- Produces `/README.md` structured into the 8 sections specified in Design Spec Section 2.

- [ ] **Step 1: Replace `README.md` with the restructured 8-section GitHub landing page**

Write `README.md` containing:
1. **Header & Pitch:** Title, runtime/SDK badges, links (`https://convey.barnamekon.com/`, `/docs`, `/docs/quickstart`, `/docs/examples`), and 3-line pitch.
2. **Try It in 30 Seconds (Zero-Dependency Simulator):** `bun run mock:gateway`, `curl` to `POST $GATEWAY_URL/v1/messages` with `"userId": "alice"`, and expected `202 Accepted` `{ "messageId": "msg_...", "state": "accepted" }`.
3. **Why Convey?** The exact 3-column comparison matrix (**DIY Provider Glue** vs. **Managed Notification SaaS** vs. **Convey (Self-Hosted)**) from Design Spec §1.3 + 6 crisp capability highlights.
4. **Architecture at a Glance:** GitHub Mermaid flowchart (`flowchart LR`) showing Caller/SDKs → Optional Go Gateway (`100→1` batch lookup) → Hono API (`SET NX` + AES-256-GCM + PG 18 Outbox Tx) → 16-Shard Murmur32v3 Relay → BullMQ (`<=30m`) / PG Promoter (`>30m`) → Provider Adapters & Circuit Breakers → Signed Webhooks (`X-Convey-Signature`) & Operator Console / `@convey/plugins`.
5. **Code Examples:**
   - **TypeScript (`@convey/sdk`):** Idempotent critical SMS OTP (`Channel.SMS`, `MessagePriority.CRITICAL`, `idempotencyKey`).
   - **cURL:** WhatsApp → SMS `fallback.rules` (`recipients.whatsapp` + `recipients.phone`, `when: { channel: "whatsapp", event: "failed" }`).
   - **Python (`convey-sdk`):** Transactional email (`Channel.EMAIL`, `MessagePriority.HIGH`, `idempotency_key`).
   - **Go (`packages/sdk-go`) & Signed Webhook Verification:** Go `client.Messages.Send` + `convey.VerifyWebhookSignature(body, sig, secret, 300*time.Second)` reading `{ event, timestamp, data }`.
   - Direct links to `/docs/examples`, `/docs/channel-examples`, `/docs/cookbook`, `/docs/plugins-examples`.
6. **What's in the Repository:** Clean directory table (`apps/server`, `apps/gateway`, `apps/web`, `apps/plugins`, `apps/mock-server`, `apps/website`, `packages/sdk`, `packages/sdk-py`, `packages/sdk-go`).
7. **Local Setup, Console Provisioning & Containers:** Preserve all exact commands from existing `README.md` (`.bun-version`, `bun install --frozen-lockfile`, `cp .env.example .env`, `bun run db:migrate`, `bun run dev:server`, tenant SQL, `create-api-key.ts` for application & operator platform keys, `dev:plugins`, `dev:web`, `CONVEY_REQUIRE_AUTH=false` dev-only note, `CONVEY_ROLE` `api`/`worker`/`all` split, Docker & Compose guides).
8. **Validation, Pre-Release Posture & Operational References:** Exact validation commands (`biome:check`, `typecheck`, `test:web`, `test:sdks`, `CONVEY_REQUIRE_AUTH=true` hardening & SDK integration tests, `test:server:ci`, `test:server:performance`), consolidated pre-release & security boundaries block (canonical schema baseline, fail-closed webhook ingress, readiness-gated adapter cohort, single-region mock qualification), and all `docs/operations/*` links.

- [ ] **Step 2: Verify README links and zero forbidden fields**

Run:
```bash
bun -e '
import { existsSync, readFileSync } from "node:fs";
const md = readFileSync("README.md", "utf8");
for (const bad of ["routing.strategy", "fallbackChain", "\"isSandbox\":"]) {
  if (md.includes(bad)) throw new Error(`Forbidden field found: ${bad}`);
}
const links = [...md.matchAll(/\]\(((?:docs|apps|packages)\/[^)#]+)\)/g)].map(m => m[1]);
for (const l of links) {
  if (!existsSync(l)) throw new Error(`Broken relative link in README.md: ${l}`);
}
console.log(`Verified ${links.length} relative links, 0 forbidden legacy fields.`);
'
```
Expected: `Verified <N> relative links, 0 forbidden legacy fields.`

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs(readme): overhaul README with 30s quickstart, comparison, Mermaid architecture, and examples"
```

---

### Task 3: Landing Page Persuasion Core — `HeroSection`, `ComparisonSection` & `FinalCtaSection`

**Files:**
- Modify: `apps/website/src/components/landing/HeroSection.tsx`
- Create: `apps/website/src/components/landing/ComparisonSection.tsx`
- Create: `apps/website/src/components/landing/FinalCtaSection.tsx`

**Interfaces:**
- Consumes: `CodeBlock` from `../ui/CodeBlock`, `Button` from `../ui/Button`, `Badge` from `../ui/Badge`, `copyToClipboard` from `../../lib/utils`.
- Produces:
  - `export function HeroSection()` in `apps/website/src/components/landing/HeroSection.tsx`
  - `export function ComparisonSection()` (`id="why-convey"`) in `apps/website/src/components/landing/ComparisonSection.tsx`
  - `export function FinalCtaSection()` in `apps/website/src/components/landing/FinalCtaSection.tsx`

- [ ] **Step 1: Update `HeroSection.tsx`**

Update `apps/website/src/components/landing/HeroSection.tsx` with:
- Outcome-first headline (`One Self-Hosted API for Every Customer Message.` / gradient span `Own the Pipeline.`) and concise subcopy covering Email, SMS, WhatsApp, Push, and Chat, `202` transactional outbox durability, AES-256-GCM PII encryption, automatic fallback, and optional Go Gateway `userId` lookup.
- Three clear CTAs: `Quickstart Guide` (`/docs/quickstart`), `Browse 4-Lang Examples` (`/docs/examples`), `Interactive Playground` (`#playground`).
- 5-tab interactive code terminal (`TypeScript` default, `cURL`, `Python`, `Go`, `30s Local`) rendered via `<CodeBlock code={currentTab.code} lang={currentTab.lang} />` with copy button and footer contract note:
  - `ts`: `@convey/sdk` `Channel.SMS`, `MessagePriority.HIGH`, `idempotencyKey: 'order-482-confirm'`
  - `curl`: `POST http://localhost:3000/v1/messages` with `recipients` + `channels`
  - `py`: `convey-sdk` `Channel.SMS`, `MessagePriority.HIGH`, `idempotency_key="order-482-confirm"`
  - `go`: `packages/sdk-go` `convey.NewClient(...)` + `client.Messages.Send(...)`
  - `local`: `bun run mock:gateway` + `bun apps/gateway/examples/send.ts` + `bun run db:migrate && bun run dev:server`
- Bottom 4-metric architectural proof strip (`HTTP 202`, `100 → 1`, `AES-256-GCM`, `TS · Py · Go`).

- [ ] **Step 2: Create `ComparisonSection.tsx`**

Create `apps/website/src/components/landing/ComparisonSection.tsx` (`id="why-convey"`, `scroll-mt-16`):
- Top 3-card Pain → Solution strip (*No more fragile notification glue*, *No per-message SaaS markup*, *Zero third-party PII custody*).
- Accessible 3-column comparison table (`DIY Provider Glue` | `Managed Notification SaaS` | `Convey (Self-Hosted)`) with the 6 engineering rows from Design Spec §1.3 and a visually highlighted `Convey` column (`bg-sky-500/5 border-sky-500/30`).

- [ ] **Step 3: Create `FinalCtaSection.tsx`**

Create `apps/website/src/components/landing/FinalCtaSection.tsx`:
- Client component (`'use client'`) with copyable terminal pill (`bun run mock:gateway`) using `copyToClipboard`, 3 primary action links (`Start Quickstart` → `/docs/quickstart`, `Explore 4-Lang Examples` → `/docs/examples`, `View on GitHub` → `https://github.com/hamidrezakks/convey`), and compact pre-release qualification summary (*"Pre-release · Single-region mock-qualified · Readiness-gated provider adapters"*).

- [ ] **Step 4: Verify TypeScript & Biome on the 3 files**

Run:
```bash
bunx tsc --noEmit -p apps/website/tsconfig.json
bun run biome:check apps/website/src/components/landing/HeroSection.tsx apps/website/src/components/landing/ComparisonSection.tsx apps/website/src/components/landing/FinalCtaSection.tsx
```
Expected: 0 TypeScript errors and 0 Biome issues.

- [ ] **Step 5: Commit**

```bash
git add apps/website/src/components/landing/HeroSection.tsx apps/website/src/components/landing/ComparisonSection.tsx apps/website/src/components/landing/FinalCtaSection.tsx
git commit -m "feat(website): upgrade HeroSection and add ComparisonSection and FinalCtaSection"
```

---

### Task 4: Landing Page Interactive Demos — `OmnichannelPlayground` & `CodeRecipesSection`

**Files:**
- Modify: `apps/website/src/components/landing/OmnichannelPlayground.tsx`
- Modify: `apps/website/src/components/landing/CodeRecipesSection.tsx`

**Interfaces:**
- Consumes: `CodeBlock`, `CodeLanguage`, `Button`, `Badge`, `copyToClipboard`.
- Produces:
  - `export function OmnichannelPlayground()` (`id="playground"`)
  - `export function CodeRecipesSection()` (`id="recipes"`)

- [ ] **Step 1: Upgrade `OmnichannelPlayground.tsx`**

Update `apps/website/src/components/landing/OmnichannelPlayground.tsx`:
- Add a row of **4 one-click Scenario Presets** above the mode/channel selector:
  1. `OTP Login` (Direct · SMS · `CRITICAL` · `+14155552671`)
  2. `Order Shipped` (Direct · WhatsApp · `HIGH` · `+14155552671`)
  3. `Deploy Alert` (Direct · Slack · `HIGH` · `C0123456789`)
  4. `User ID Fan-Out` (Go Gateway · Email · `HIGH` · `userId: 'alice'`)
- Render the generated snippet via `<CodeBlock code={getGeneratedCode()} lang={langMap[lang]} />` (`typescript`→`'ts'`, `curl`→`'bash'`, `python`→`'py'`, `go`→`'go'`).
- Expand the simulated `202 Accepted` preview card to show the full JSON envelope (`messageId`, `state: "accepted"`, `createdAt`) alongside `traceparent` and active dispatch mode.

- [ ] **Step 2: Upgrade `CodeRecipesSection.tsx` to 8 recipes × 4 languages**

Update `apps/website/src/components/landing/CodeRecipesSection.tsx`:
- Extend `Recipe.languages` to `{ ts: string; py: string; go: string; curl: string }` and add `Go` as the 4th language tab (`TypeScript`, `Python`, `Go`, `cURL`), rendering code via `<CodeBlock />`.
- Include all 8 verified recipes with deep links to exact docs sections:
  1. **Idempotent Critical OTP** (`POST /v1/messages` → `/docs/examples#idempotent-critical-otp`)
  2. **Send by `userId` (Go Gateway)** (`POST $GATEWAY_URL/v1/messages` → `/docs/gateway`)
  3. **WhatsApp → SMS Fallback** (`fallback.rules` → `/docs/cookbook#whatsapp-to-sms-fallback`)
  4. **Scheduled & Expiring Message** (`scheduledAt` + `expiresAt` → `/docs/cookbook#scheduled-and-expiring-messages`)
  5. **Bulk Campaign Dispatch (500/req)** (`POST /v1/messages/bulk` → `/docs/examples#bulk-dispatch`)
  6. **DLQ Mutated Replay & Dry-Run** (`POST /v1/dlq/replay-mutated` → `/docs/cookbook#dlq-inspection-and-mutated-replay`)
  7. **Signed Webhook Verification** (`X-Convey-Signature` → `/docs/webhooks#verify-the-signature-before-parsing`)
  8. **Inbox & RFC 8058 Preferences** (`@convey/plugins` → `/docs/plugins-examples`)
- Note: Use `convey.VerifyWebhookSignature` + `json.Unmarshal` in the Go webhook recipe (NOT `ConstructWebhookEvent`).

- [ ] **Step 3: Verify TypeScript & Biome**

Run:
```bash
bunx tsc --noEmit -p apps/website/tsconfig.json
bun run biome:check apps/website/src/components/landing/OmnichannelPlayground.tsx apps/website/src/components/landing/CodeRecipesSection.tsx
```
Expected: 0 TypeScript errors and 0 Biome issues.

- [ ] **Step 4: Commit**

```bash
git add apps/website/src/components/landing/OmnichannelPlayground.tsx apps/website/src/components/landing/CodeRecipesSection.tsx
git commit -m "feat(website): add playground presets and expand CodeRecipesSection to 8 4-language recipes"
```

---

### Task 5: Landing Page Proof Sections, Layout Chrome & Page Wiring

**Files:**
- Modify: `apps/website/src/components/landing/ArchitectureVisualizer.tsx`
- Modify: `apps/website/src/components/landing/WhatsAppRoiCalculator.tsx`
- Modify: `apps/website/src/components/landing/ProviderMatrixSection.tsx`
- Modify: `apps/website/src/components/landing/BenchmarkSection.tsx`
- Modify: `apps/website/src/components/landing/FeatureGrid.tsx`
- Modify: `apps/website/src/components/layout/Navbar.tsx`
- Modify: `apps/website/src/components/layout/Footer.tsx`
- Modify: `apps/website/src/app/layout.tsx`
- Modify: `apps/website/src/app/page.tsx`

**Interfaces:**
- Consumes all landing components from Tasks 3–4 plus `CodeBlock` from Task 1.
- Produces updated `HomePage` section sequence and updated `Navbar`/`Footer` navigation.

- [ ] **Step 1: Upgrade `ArchitectureVisualizer.tsx` & `FeatureGrid.tsx`**

- In `ArchitectureVisualizer.tsx`:
  - Add a connected visual step flow bar linking the 6 stages cleanly on desktop (`lg:flex items-center`) with animated active progress border.
  - Render each stage's schematic snippet using `<CodeBlock code={current.codeSnippet} lang={current.lang} />`.
  - Update Stage 3 to mention masked PII & stripped channel metadata outside `_encryptedEnvelope`, Stage 5 to highlight `CONVEY_ROLE` (`api` / `worker` / `all`) horizontal scaling + advisory-locked maintenance, and Stage 6 to note fail-closed signed webhook ingress (`POST /v1/webhooks/:provider`).
- In `FeatureGrid.tsx`:
  - Expand from 6 to **8 capability cards** (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4` or responsive 2×4 grid), adding **API & Worker Split (`CONVEY_ROLE`)** and **Operator Console & Plugins (RFC 8058)**.

- [ ] **Step 2: Tighten `WhatsAppRoiCalculator.tsx`, `ProviderMatrixSection.tsx` & `BenchmarkSection.tsx`**

- In `WhatsAppRoiCalculator.tsx`: tighten subcopy so it reads crisply while preserving the explicit `sessionOptimization.enabled` + vendor fee disclaimer.
- In `ProviderMatrixSection.tsx`: frame readiness gating as intentional production safety (*"Readiness-Gated Adapter Registry — incomplete adapters remain disabled until verified against vendor contract suites"*), keeping `Contract-tested` (`Resend`, `Twilio`) vs `Catalog` tiers completely accurate.
- In `BenchmarkSection.tsx`: lead cleanly with measured numbers (`27.76 ms` burst p95, `91.41 ms` sustained p95, `14 ns / 0 B` route allowlist, `100→1` lookup burst `-53%` time) and concise methodology link (`/docs/benchmarks`).

- [ ] **Step 3: Update `Navbar.tsx`, `Footer.tsx`, `layout.tsx`, and `page.tsx`**

- In `Navbar.tsx`: set `navLinks` to:
  - `{ href: '/docs', label: 'Docs', icon: BookOpen, isPrimary: true }`
  - `{ href: '#why-convey', label: 'Why Convey', icon: ShieldCheck }`
  - `{ href: '#playground', label: 'Playground', icon: Terminal }`
  - `{ href: '#recipes', label: 'Recipes', icon: Zap }`
  - `{ href: '#architecture', label: 'Architecture', icon: Cpu }`
  - `{ href: '#providers', label: 'Providers', icon: Radio }`
  - `{ href: '#benchmarks', label: 'Benchmarks', icon: Activity }`
- In `Footer.tsx`: add links to `/docs/examples`, `/docs/channel-examples`, `/docs/cookbook`, and `/docs/plugins-examples`.
- In `layout.tsx`: update `metadata.description` to match the outcome-first pitch cleanly.
- In `page.tsx`: compose sections in exact spec order:
  `<Navbar />` → `<main>` (`<HeroSection />`, `<ComparisonSection />`, `<OmnichannelPlayground />`, `<CodeRecipesSection />`, `<ArchitectureVisualizer />`, `<WhatsAppRoiCalculator />`, `<ProviderMatrixSection />`, `<BenchmarkSection />`, `<FeatureGrid />`, `<FinalCtaSection />`) → `<Footer />`.

- [ ] **Step 4: Build website & run Biome check**

Run:
```bash
bun run build:website
bun run biome:check apps/website/src/
```
Expected: `next build` exits 0 and Biome reports 0 errors.

- [ ] **Step 5: Commit**

```bash
git add apps/website/src/components/landing/ArchitectureVisualizer.tsx apps/website/src/components/landing/WhatsAppRoiCalculator.tsx apps/website/src/components/landing/ProviderMatrixSection.tsx apps/website/src/components/landing/BenchmarkSection.tsx apps/website/src/components/landing/FeatureGrid.tsx apps/website/src/components/layout/Navbar.tsx apps/website/src/components/layout/Footer.tsx apps/website/src/app/layout.tsx apps/website/src/app/page.tsx
git commit -m "feat(website): rewire landing page flow and polish architecture, benchmarks, and navigation"
```

---

### Task 6: Docs Core Hub, Channel Examples & Sidebar IA

**Files:**
- Modify: `apps/website/content/docs/meta.json`
- Modify: `apps/website/content/docs/index.mdx`
- Modify: `apps/website/content/docs/quickstart.mdx`
- Modify: `apps/website/content/docs/examples.mdx`
- Create: `apps/website/content/docs/channel-examples.mdx`

**Interfaces:**
- Uses Fumadocs `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>`, `<Tab value="...">`, `<Callout>`, `<Cards>`, `<Card>`.
- Produces anchor IDs referenced by `CodeRecipesSection` and `FinalCtaSection`:
  - `/docs/examples#idempotent-critical-otp`
  - `/docs/examples#bulk-dispatch`
  - `/docs/channel-examples`

- [ ] **Step 1: Update `meta.json`, `index.mdx`, and `quickstart.mdx`**

- `meta.json`:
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
- `index.mdx`: outcome-first overview + Cards for Core Building Blocks and Documentation & Examples (`quickstart`, `examples`, `channel-examples`, `cookbook`, `plugins-examples`, `architecture`, `api-reference`, `gateway`, `webhooks`, `providers`, `sdks`, `benchmarks`).
- `quickstart.mdx`: crisp intro emphasizing the 30-second `bun run mock:gateway` tryout first, followed by local server + tenant/API-key provisioning + first `202` message + operator console setup (keeping every command intact).

- [ ] **Step 2: Upgrade `examples.mdx` to 5 core 4-language examples**

In `apps/website/content/docs/examples.mdx`, replace existing partial coverage with 5 complete examples, each wrapped in `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>` plus an **Expected Response** JSON block:
1. `## Send by userId (Go Gateway)`
2. `## Idempotent Critical OTP` (includes `409 IDEMPOTENCY_CONFLICT` handling note)
3. `## Transactional Email & Template Preview` (`POST /v1/messages` + `POST /v1/messages/templates/preview`)
4. `## Bulk Dispatch` (`POST /v1/messages/bulk` up to 500 messages + iterating `items[].statusCode`)
5. `## Inspect Delivery State, Timeline & Trace` (`GET /v1/messages/:messageId?include=timeline`, `/timeline`, `/trace`)

- [ ] **Step 3: Create `channel-examples.mdx` covering all 7 wire channels + Fan-Out**

Create `apps/website/content/docs/channel-examples.mdx` with 4-language `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>` + expected `202 Accepted` response JSON for:
1. `## Email` (`recipients.email`, `subject`, `html`, `text`, optional `render`)
2. `## SMS` (`recipients.phone`, `text`)
3. `## WhatsApp` (`recipients.whatsapp`, `template`, `language`, `variables` + opt-in 24h session text note)
4. `## Push — Firebase Cloud Messaging (FCM)` (`recipients.fcmTokens`, `title`, `body`, string-valued `data`)
5. `## Push — Apple Push Notification Service (APNs)` (`recipients.apnsTokens`, `title`, `body`, `badge`, `sound`, `data`; uses raw `channels` + `recipients` in TS/Python/Go where `Channel.APNS` is not in the TS enum)
6. `## Slack` (`recipients.slack.channelId`, `text`, Block Kit `blocks`)
7. `## Telegram` (`recipients.telegramChatId`, `text`, `parseMode`)
8. `## Multi-Channel Fan-Out` (Email + FCM + Slack in one atomic request)

- [ ] **Step 4: Verify MDX compilation and build**

Run: `bun run build:website`
Expected: Fumadocs compiles all MDX files and `next build` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/website/content/docs/meta.json apps/website/content/docs/index.mdx apps/website/content/docs/quickstart.mdx apps/website/content/docs/examples.mdx apps/website/content/docs/channel-examples.mdx
git commit -m "docs(website): add multi-language core examples, channel examples, and updated docs IA"
```

---

### Task 7: Docs Cookbook, Plugins Examples & Expanded Webhooks

**Files:**
- Modify: `apps/website/content/docs/cookbook.mdx`
- Create: `apps/website/content/docs/plugins-examples.mdx`
- Modify: `apps/website/content/docs/webhooks.mdx`

**Interfaces:**
- Produces anchor IDs referenced by `CodeRecipesSection`:
  - `/docs/cookbook#whatsapp-to-sms-fallback`
  - `/docs/cookbook#scheduled-and-expiring-messages`
  - `/docs/cookbook#dlq-inspection-and-mutated-replay`
  - `/docs/plugins-examples`
  - `/docs/webhooks#verify-the-signature-before-parsing`

- [ ] **Step 1: Upgrade `cookbook.mdx` to 7 complete 4-language runnable workflows**

Rewrite `apps/website/content/docs/cookbook.mdx` so every recipe has a complete runnable `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>` block and expected response JSON (no partial JSON fragments!):
1. `## WhatsApp to SMS Fallback` (`fallback.rules`, `when: { channel: "whatsapp", event: "failed" }`)
2. `## Multi-Channel Cascade Escalation` (`cascade: { enabled: true, steps: [...], cancelOnEvent: ["DELIVERED", "OPENED"] }`)
3. `## Scheduled and Expiring Messages` (`scheduledAt` + `expiresAt`, noting `<=30m` BullMQ vs `>30m` PostgreSQL promoter)
4. `## Batch Lifecycle Control` (`POST /v1/batches`, `GET /v1/batches/:batchId`, `POST /v1/batches/:batchId/pause`, `resume`, `cancel`)
5. `## DLQ Inspection and Mutated Replay` (`GET /v1/dlq`, `POST /v1/dlq/replay-mutated` with `dryRun: true` then `dryRun: false`, automatic AES-256-GCM re-encryption)
6. `## Suppressions and Sandbox Isolation` (`POST /v1/suppressions`, `X-Convey-Sandbox: true`, `GET /v1/sandbox/messages`)
7. `## Provider Registration` (`POST /v1/admin/providers/register` with Resend, Twilio, and WhatsApp Business shapes)

- [ ] **Step 2: Create `plugins-examples.mdx`**

Create `apps/website/content/docs/plugins-examples.mdx` documenting `@convey/plugins` (`http://localhost:3001`, proxied by the operator console) with 4-language `<Tabs items={['cURL', 'TypeScript', 'Python', 'Go']}>` + expected JSON responses:
1. `## In-App Notification Inbox` (`/api/v1/plugins/inbox`):
   - Create notification (`POST /api/v1/plugins/inbox`)
   - Fetch paginated / unread feed (`GET /api/v1/plugins/inbox/:recipientId?tenantId=...&unreadOnly=true`)
   - Mark specific IDs read (`PATCH /api/v1/plugins/inbox/:recipientId/read`)
   - Mark all read (`PATCH /api/v1/plugins/inbox/:recipientId/read-all`)
   - Archive notifications (`PATCH /api/v1/plugins/inbox/:recipientId/archive`)
2. `## Preferences & RFC 8058 Unsubscribe` (`/api/v1/plugins/preferences`):
   - Create & list topics (`POST`/`GET /api/v1/plugins/preferences/topics`)
   - Upsert recipient preferences & quiet hours (`PUT /api/v1/plugins/preferences/:recipientId`)
   - Pre-dispatch preference check (`POST /api/v1/plugins/preferences/check`)
   - One-click RFC 8058 unsubscribe (`GET`/`POST /api/v1/plugins/preferences/unsubscribe`)

- [ ] **Step 3: Expand `webhooks.mdx` with 4-framework HMAC verification receivers**

In `apps/website/content/docs/webhooks.mdx`, preserve all existing subscription, envelope, retry, and inbound provider sections, and upgrade `## Verify the signature before parsing` with `<Tabs items={['TypeScript (Web Fetch / Next.js)', 'Node.js (Express)', 'Python (FastAPI)', 'Go (net/http)']}>`:
- TypeScript: `verifyWebhookSignature(rawBody, signature, secret, 300)` from `@convey/sdk`
- Express: `express.raw({ type: 'application/json' })` + `verifyWebhookSignature`
- Python / FastAPI: `await request.body()` + `hmac.new` + `hmac.compare_digest` over `f"{ts}.".encode() + raw_body`
- Go / `net/http`: `convey.VerifyWebhookSignature(body, sig, secret, 300*time.Second)` + `json.Unmarshal` into `{ Event, Timestamp, Data }`

- [ ] **Step 4: Verify MDX compilation and build**

Run: `bun run build:website`
Expected: Fumadocs compiles all MDX files and `next build` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/website/content/docs/cookbook.mdx apps/website/content/docs/plugins-examples.mdx apps/website/content/docs/webhooks.mdx
git commit -m "docs(website): expand cookbook, plugins examples, and 4-framework webhook receivers"
```

---

### Task 8: End-to-End Contract Audit, Link Check & Full Verification Gate

**Files:**
- Modify (only if findings arise): any file flagged by contract, link, build, or lint checks.

- [ ] **Step 1: Run contract & link audit across README, website, and docs**

Run:
```bash
bun -e '
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const docsDir = "apps/website/content/docs";
const mdxFiles = readdirSync(docsDir).filter((f) => f.endsWith(".mdx"));
const slugSet = new Set(mdxFiles.map((f) => f.replace(/\.mdx$/, "")));

const filesToCheck = [
  "README.md",
  ...mdxFiles.map((f) => join(docsDir, f)),
  "apps/website/src/components/landing/HeroSection.tsx",
  "apps/website/src/components/landing/ComparisonSection.tsx",
  "apps/website/src/components/landing/OmnichannelPlayground.tsx",
  "apps/website/src/components/landing/CodeRecipesSection.tsx",
  "apps/website/src/components/landing/ArchitectureVisualizer.tsx",
  "apps/website/src/components/landing/FeatureGrid.tsx",
  "apps/website/src/components/landing/FinalCtaSection.tsx",
  "apps/website/src/components/layout/Navbar.tsx",
  "apps/website/src/components/layout/Footer.tsx",
];

for (const file of filesToCheck) {
  const text = readFileSync(file, "utf8");
  for (const forbidden of ["routing.strategy", "fallbackChain"]) {
    if (text.includes(forbidden) && file !== "apps/website/content/docs/providers.mdx") {
      throw new Error(`Forbidden legacy reference (${forbidden}) in ${file}`);
    }
  }
  for (const match of text.matchAll(/(?:href=["'\''(]|\]\()\/docs(?:\/([a-z0-9-]+))?(?:#([a-z0-9-]+))?/g)) {
    const slug = match[1] ?? "index";
    const anchor = match[2];
    if (!slugSet.has(slug)) {
      throw new Error(`Broken /docs slug "${slug}" referenced in ${file}`);
    }
    if (anchor) {
      const targetDoc = readFileSync(join(docsDir, `${slug}.mdx`), "utf8");
      const headings = [...targetDoc.matchAll(/^#{1,6}\s+(.+)$/gm)].map((h) =>
        h[1].toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-").replace(/^-+|-+$/g, ""),
      );
      if (!headings.includes(anchor)) {
        throw new Error(`Broken anchor #${anchor} for /docs/${slug} referenced in ${file}`);
      }
    }
  }
}
console.log(`Contract & docs slug audit passed across ${filesToCheck.length} files.`);
'
```
Expected: `Contract & docs slug audit passed across 25 files.` (or exact file count).

- [ ] **Step 2: Run full test, build, typecheck, lint, and website extraction suite**

Run:
```bash
bun test apps/website/src/lib/syntax-highlight.test.ts
bun run build:website
bun run typecheck
bun run biome:check
python3 -m unittest scripts/tests/test_extract_website.py
```
Expected: Every command exits 0 with zero errors.

- [ ] **Step 3: Inspect final git status and commit history**

Run:
```bash
git log -n 8 --oneline
git status --short
```
Expected: Clean commits for Tasks 1–7 (plus spec and plan commits), zero unintended changes staged or committed.
