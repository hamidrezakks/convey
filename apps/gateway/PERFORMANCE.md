# Gateway batching and performance

The gateway batches **customer lookups**, then enriches each original notification request and forwards it separately to Convey. Convey still owns notification acceptance, delivery, idempotency and budget accounting. No database changes or shared cache are needed.

## Defaults and resource bounds

- Customer lookup mode defaults to `bulk`: `POST /v1/customers/resolve`.
- Collect requests for up to **300 ms from the first request**, or flush when **100 requests** or **100 unique user IDs** are collected, whichever comes first. Traffic does not restart the timer.
- Batches are isolated by the full verified **tenant + team + sandbox** scope. A user ID in another scope is a separate lookup.
- Deduplicate IDs across those requests. Larger message submissions are split into customer calls containing at most **100 unique IDs** each; all contacts for an original submission must resolve before that submission reaches Convey.
- Admit at most **1,024 outstanding lookup submissions**, including queued and running work. Use **8 batch workers**. Overload or shutdown returns `503 CUSTOMER_BUSY` with `Retry-After: 1` rather than growing an unbounded work queue.
- `CUSTOMER_LOOKUP_MODE=single` uses the reference GET adapter with at most eight concurrent lookups per active batch worker (64 total). It can deduplicate repeated users, but cannot turn a single-only customer API into a native bulk API.
- `CUSTOMER_BATCH_WAIT=25ms` shortens the collection window. `0s` removes intentional waiting while retaining bounded workers; batching efficiency will be lower. Values must be between `0s` and `1s`.

A lone request can wait the full 300 ms before lookup. Worker contention and customer network time are additional, all within the original 15-second request deadline. Set a shorter wait for latency-sensitive notifications. The 100-request threshold is per scope and per gateway process; replicas do not coordinate batches.

## Correctness under concurrency

The batcher stores copied user IDs and request contexts, never a Fiber request context or borrowed body buffer. Cancelled queued callers are skipped. One caller's short deadline does not cancel neighbouring requests; a shared lookup uses the latest live deadline, capped at 15 seconds. Results are copied per caller before pooled scratch storage is cleared.

The customer adapter can return found users together with `ErrNotFound`. In the HTTP bulk contract, return 200 with missing users omitted: only submissions needing a missing user fail with 422. A whole-response 404, unavailable service, malformed record, duplicate record or foreign scope affects every submission depending on that lookup chunk. No automatic splitting/retry storm is attempted on these failures.

Explicit recipient overrides remain supported. Fully specified recipients skip the customer lookup and collection wait. Authentication occurs before batching and is not cached. Notification payloads, caller credentials and idempotency keys stay separate between callers.

During shutdown, the HTTP listener drains before the batcher closes. Closing the batcher flushes pending groups, rejects new work and waits for workers within the shutdown deadline. Cancelled callers can return immediately; already-running Fiber network calls finish or reach their socket deadline. There is no extra goroutine per outbound call to simulate immediate cancellation.

## CPU and memory choices

All production outbound calls—Convey authentication, customer lookup and Convey forwarding—use Fiber's client `DoDeadline` API over fasthttp. The clients are created once, with connection reuse, 128 connections per host per response-limit client, no redirects and a single network attempt. Raw signed callback bodies and paths are preserved.

Three clients enforce response limits during reading: 64 KiB for auth, 4 MiB for customers and 32 MiB for forwarded APIs. Incoming requests remain capped at 4 MiB. These are per-request limits, not a total process memory budget.

Two explicit `sync.Pool` instances reuse outbound request/response objects and batch scratch maps/slices. Body bytes are cleared before reuse. Buffers above 64 KiB are retired before fasthttp reset so they cannot enter its internal body pool. Oversized batch scratch is discarded. Pools contain temporary storage, not a cross-request customer cache; Go may discard pooled objects at any collection.

Per-request structured logging uses debug level, off by default, to avoid synchronous info-log formatting and writes on every request. Bodies, addresses and credentials are never logged.

## Measured results — 2026-10-03

Environment: Apple M5 Max, macOS arm64, Go 1.27.1, default GOMAXPROCS 18. All services ran locally with synthetic data and no vendor calls. These results describe this benchmark, not production throughput or a deployment sizing guarantee.

Three runs, two seconds each; median values:

| Benchmark | Without batching | With batching |
| --- | ---: | ---: |
| Customer HTTP calls per burst of 100 distinct users | 100 | 1 |
| Time per 100-request burst | 1.479 ms | 0.693 ms |
| Allocated bytes per burst | 578,384 | 400,732 |
| Allocations per burst | 8,656 | 3,186 |

This is 99% fewer customer calls, approximately 53% less elapsed time, 31% fewer allocated bytes and 63% fewer allocations. A full burst reaches the threshold, so it does not incur the 300 ms timer wait. Each case uses the same Fiber HTTP adapter and mock endpoint; only batching changes.

| Outbound GET benchmark | net/http comparison | Pooled Fiber |
| --- | ---: | ---: |
| Median time per call | 61.845 µs | 51.901 µs |
| Allocated bytes per call | 5,991 | 2,836 |
| Allocations per call | 68 | 31 |

The net/http comparison drains the response body; Fiber also constructs the response headers used by the gateway. Both reuse connections and include the same local mock server in the process.

A separate fixed-work run executed 1,000 bursts of 100 requests (100,000 requests) in each case:

| Process measurement | Unbatched | Batched |
| --- | ---: | ---: |
| Wall time | 1.78 s | 0.72 s |
| User + system CPU time | 17.09 s | 1.95 s |
| Maximum resident set | 33.08 MiB | 27.39 MiB |

CPU can exceed wall time across cores. This is a single fixed-work sample and includes the mock server and test harness, not just the gateway. CPU and heap profiles were also collected and inspected; they are diagnostic snapshots, not a long-running leak or production-load certification.

## Reproduce

From `apps/gateway`:

```sh
go test -race -count=1 ./...
go vet ./...
go run ./cmd/simulator
go test ./internal/customer -run '^$' -bench BenchmarkHTTPBatching -benchmem -benchtime=2s -count=3
go test ./internal/outbound -run '^$' -bench BenchmarkOutbound -benchmem -benchtime=2s -count=3

go test ./internal/customer -run '^$' -bench BenchmarkHTTPBatching \
  -benchtime=3s -cpuprofile=/tmp/convey-cpu.out \
  -memprofile=/tmp/convey-memory.out -o /tmp/convey-customer.test
go tool pprof -top /tmp/convey-customer.test /tmp/convey-cpu.out
go tool pprof -top -inuse_space /tmp/convey-customer.test /tmp/convey-memory.out

# macOS fixed-work measurements; the anchors exclude the other sub-benchmark.
/usr/bin/time -l /tmp/convey-customer.test -test.run='^$' \
  -test.bench='^BenchmarkHTTPBatching$/^unbatched$' -test.benchtime=1000x -test.benchmem
/usr/bin/time -l /tmp/convey-customer.test -test.run='^$' \
  -test.bench='^BenchmarkHTTPBatching$/^batched$' -test.benchtime=1000x -test.benchmem
```

Validation passed: uncached race tests, vet, configuration/overload checks, transport no-retry/redirect/deadline/body-limit/pool tests, and 56 simulator scenarios. Forty concurrent same-user requests used one customer HTTP call in each lookup mode. Linux Docker repeated all 56 scenarios; the production image passed single/bulk enrichment, rejection, raw callbacks, non-root/read-only operation and SIGTERM checks. See [SIMULATOR.md](SIMULATOR.md#batching-verification-2026-10-03) for the tested image. Hosted CI was not awaited.

## Route matching after structural refactor (2026-10-10)

The route inventory is compiled once into static lookups and parameterized segment
patterns. Request-time checks no longer split every inventory pattern and the
incoming path into new slices. The inventory parity test remains in place; boundary
cases and a fuzz comparison against the original matcher protect its semantics.

Local Go 1.27.1 measurements on macOS arm64 (Apple M5 Max), two runs per case:

| POST path | Before | After | Allocations before → after |
| --- | --- | --- | --- |
| `/v1/messages` | 531–549 ns/op | 14–15 ns/op | 14 → 0 (800 → 0 B/op) |
| `/v1/webhooks/provider/status` | 2,565–2,571 ns/op | 306–382 ns/op | 46 → 0 (3,376 → 0 B/op) |
| `/v1/not-exposed` | 1,932–1,959 ns/op | 224–228 ns/op | 46 → 0 (2,640 → 0 B/op) |

Reproduce with:

```sh
go test ./internal/gateway -run TestAllowed -bench BenchmarkAllowed -benchmem -count=2
```

These are route-allowlist microbenchmarks, not end-to-end throughput measurements.
Customer lookup, batching wait, authentication, and upstream network latency remain
part of request latency. No customer caching, retry, concurrency, or timeout policy
changed in this refactor.

## Sonic JSON migration (2026-10-10)

Gateway JSON operations and Fiber encoding/decoding now use Sonic v1.15.4 through
`internal/jsoncodec`. `sonic.ConfigStd` retains sorted map keys, HTML escaping,
raw-value validation, and copied strings. The gateway keeps `json.RawMessage` as
its opaque-field representation to preserve large numbers and unknown fields.
Compatibility tests cover these properties and buffer ownership after source bytes
are cleared. Standard-library JSON remains in tests as an independent oracle.

The local macOS arm64 / Apple M5 Max measurements below are medians of three
uncontended runs. Each operation decodes into raw-message maps and encodes the
result, matching the gateway's opaque-payload representation:

| Workload | encoding/json | Sonic ConfigStd | Allocations per operation |
| --- | --- | --- | --- |
| One message | 2,189 ns/op | 2,500 ns/op | 23 → 27; 1,156 → 2,344 B/op |
| 100-message array | 203,537 ns/op | 208,625 ns/op | 2,013 → 2,110; 118,102 → 196,872 B/op |

Sonic is approximately 14% slower for this small-message case and 2.5% slower
for this bulk case, with higher allocation volume. This migration implements the
chosen JSON library; it does not establish a throughput improvement. The earlier
route-matching gains still apply. Safety and deterministic encoding were retained
rather than switching to Sonic's less restrictive fastest configuration.

```sh
go test ./internal/jsoncodec -run '^$' \
  -bench 'Benchmark(Message|BulkMessage)JSON' -benchmem -count=3
```

Race tests, malformed-input fuzzing, the real-HTTP simulator, and the runnable
customer-service examples pass with Sonic. CGO-free Linux amd64 and arm64 builds
also pass; this does not claim Linux container runtime verification for the Sonic
migration.

## Enrichment optimization after profiling (2026-10-10)

The isolated raw-map benchmark above remains useful for comparing serializers, but
it does not measure all work performed by the gateway. Profiling and the complete
`BenchmarkEnrichment` workload led to three changes:

- Plain ASCII JSON strings use one owned copy instead of constructing a full Sonic
  decoder. Escaped strings, Unicode, null, malformed input, and other types still
  use `sonic.ConfigStd`; uncommon scalar strings also receive a standard-library
  syntax check for malformed control bytes. A differential fuzz test compares string behavior with
  `encoding/json`, and an allocation test enforces the one-copy bound.
- Channel validation decodes only the `channel` discriminator into a typed
  structure with exact-case keys, preserving the original map lookup semantics.
  The original channel content remains in the raw message, preserving
  unknown fields and large numbers without allocating temporary content maps.
- Bulk envelopes encode the message array directly. They no longer marshal that
  array into a raw value and then parse/compact it again during envelope encoding.

Median of three sequential local runs on Go 1.27.1, macOS arm64, Apple M5 Max:

| Enrichment workload | Original encoding/json pipeline | Initial Sonic pipeline | Optimized Sonic pipeline |
| --- | --- | --- | --- |
| Single email + SMS message | 5,699 ns/op | 6,707 ns/op | 5,097 ns/op |
| 100-message envelope | 631,016 ns/op | 730,365 ns/op | 473,222 ns/op |
| Single allocations | 72; 3,968 B/op | 107; 7,899 B/op | 74; 5,680 B/op |
| Bulk allocations | 5,752; 549,893 B/op | 8,953; 1,057,709 B/op | 5,634; 545,400 B/op |

The optimized pipeline takes approximately **11% less CPU time for one message and
25% less for 100 messages than the original encoding/json pipeline**. Compared with
the initial Sonic pipeline, the reductions are about 24% and 35%. Single-message
allocated bytes remain higher than the original standard-library pipeline; the
improvement is in CPU time, not an across-the-board memory reduction.

Each run performs validation, scoped lookup preparation, an in-memory resolver,
recipient merging, and final payload encoding. All cases use the same email/SMS
payload and preserve the unknown large-integer metadata. The original serializer
baseline uses a frozen copy of the pre-optimization gateway with its JSON adapter
swapped to `encoding/json`; it does not include the new fast path or reduced
channel/envelope work. No network latency or 300 ms batching wait is included.

```sh
go test ./internal/gateway -run '^$' -bench BenchmarkEnrichment -benchmem -count=3
go test ./internal/jsoncodec -run '^$' \
  -fuzz '^FuzzStringDecodeCompatibility$' -fuzztime=10s -parallel=2
```

## Lower allocation pressure (2026-10-12)

The gateway now reuses bounded request scratch containers and recipient encoding
buffers. Reset clears maps, strings, all slice capacity, and serialized address
bytes before reuse. It discards batches above 128 scratch slots, maps above 32
fields, and recipient buffers above 1 KiB; the supported request limit remains
500 messages. Channel structs are also cleared between messages within a batch,
so omitted fields cannot inherit another message's discriminator.

Scalar string extraction avoids a temporary heap destination. Recipient encoding
uses Sonic's caller-owned buffer API with sorted keys, compact validated raw JSON,
and UTF-8 normalization. HTML escaping runs when sensitive characters are present,
producing the same bytes as ConfigStd. The final response remains independently
owned after scratch storage is returned.

Fresh sequential comparisons, median of five runs on the same Go 1.27.1 / Apple M5
Max / macOS arm64 environment:

| Workload | Original encoding/json | Previous Sonic optimization | Current Sonic |
| --- | --- | --- | --- |
| Single CPU time | 5,651 ns/op | 5,011 ns/op | 4,747 ns/op |
| Single allocated bytes | 3,969 B/op | 5,675 B/op | 3,812 B/op |
| Single allocations | 72 | 74 | 50 |
| Bulk 100 CPU time | 619,005 ns/op | 469,988 ns/op | 445,725 ns/op |
| Bulk 100 allocated bytes | 549,934 B/op | 549,454 B/op | 371,720 B/op |
| Bulk 100 allocations | 5,752 | 5,634 | 3,924 |

Against the original standard-library pipeline, allocated bytes decrease **4% for
single messages and 32% for bulk**, while CPU time decreases **16% and 28%**.
Against the previous Sonic optimization, allocated bytes decrease about **33%** in
both cases and CPU time decreases about **5%**. These are steady-state enrichment
allocation measurements, not total process RSS or network latency guarantees;
Sonic and the bounded scratch pool retain reusable storage. Cold requests and
oversized batches may allocate more. The workload and original serializer baseline
are the same as the preceding section. The previous Sonic snapshot includes all
October 10 speed improvements. [All five raw runs](benchmarks/memory-2026-10-12.txt)
are retained for inspection.

Validation: regular and race suites (including the HTTP simulator), vet, build,
real-HTTP single/bulk customer-service examples, and differential fuzzing for
string extraction, scratch encoding, and malformed enrichment. The allocation
budget test excludes race builds because race instrumentation intentionally drops
pool entries and adds allocations; ownership and isolation tests run in both modes.
