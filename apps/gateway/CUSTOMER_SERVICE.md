# Connect the gateway to your customer service

The request flow is:

```text
Your backend → Gateway → Convey /v1/auth/session (verify caller and scope)
                       → Customer service (resolve missing recipient addresses)
                       → Convey /v1/messages or /v1/messages/bulk (submit)
```

You configure two independent credentials. `CONVEY_API_KEY` belongs to your application and is sent to the gateway. `CUSTOMER_TOKEN` belongs to the gateway and is sent only to your customer service. The gateway forwards the caller's Convey key to Convey; it does not read `CONVEY_API_KEY` from its own environment.

## 1. Try the sender without a real customer service

In terminal one, from the repository root:

```sh
bun run mock:gateway
```

In terminal two, replace the port with the gateway URL printed by that command:

```sh
export GATEWAY_URL=http://127.0.0.1:REPLACE_WITH_PRINTED_PORT
export CONVEY_API_KEY=demo-key
export REQUEST_KEY=example-order-001
bun apps/gateway/examples/send.ts

# A separate logical request, with one idempotency key per user:
REQUEST_KEY=example-campaign-001 bun apps/gateway/examples/send.ts --bulk
```

Both examples send email and SMS by `userId`, without supplying addresses. The simulator resolves synthetic profiles and returns mock acceptance; it sends no notifications. The sender prints the HTTP status and response body. For bulk responses, inspect the individual `items` as well as the HTTP status.

Use a new `REQUEST_KEY` for a new logical notification. Keep the same key and payload when retrying that notification. A transport timeout leaves acceptance uncertain; the example does not automatically retry.

## 2. Start a standalone customer API

The runnable [customer-service.ts](examples/customer-service.ts) example exposes both supported HTTP contracts. It maps existing-style fields (`emailAddress`, `mobileNumber`) to Convey's `recipients.email` and `recipients.phone`.

From the repository root:

```sh
CUSTOMER_TOKEN=local-directory-demo-token \
EXAMPLE_TENANT_ID=demo-tenant \
EXAMPLE_TEAM=orders \
bun apps/gateway/examples/customer-service.ts
```

It listens at `http://127.0.0.1:4000` and contains `alice` and `bob`. The example credential has access only to the configured tenant/team and `isSandbox: false`. Requests for another scope receive 403. Use the tenant ID and team returned by your real Convey API key when connecting a real Convey instance:

```sh
curl "$CONVEY_URL/v1/auth/session" \
  -H "Authorization: Bearer $CONVEY_API_KEY"
```

`EXAMPLE_TENANT_ID`, `EXAMPLE_TEAM`, and `CUSTOMER_PORT` configure only this sample service; they are not gateway settings. The service uses synthetic in-memory data. Replace `customerRecord` with your tenant-scoped database/service lookup when implementing the contract in your application. A real integration must authorize the dedicated credential for the requested tenant, team, and sandbox before querying data. Echoing caller-supplied scope without authorization is insufficient.

## 3. Connect the gateway using bulk customer lookup

With your authenticated Convey API running at `http://127.0.0.1:3000`, start the gateway in another terminal:

```sh
cd apps/gateway
CONVEY_URL=http://127.0.0.1:3000 \
CUSTOMER_URL=http://127.0.0.1:4000 \
CUSTOMER_TOKEN=local-directory-demo-token \
CUSTOMER_LOOKUP_MODE=bulk \
CUSTOMER_LOOKUP_PATH=/v1/customers/resolve \
CUSTOMER_BATCH_WAIT=25ms \
GATEWAY_LISTEN=127.0.0.1:8080 \
go run ./cmd/gateway
```

The gateway reads environment variables directly, not `.env` files. `CONVEY_URL` and `CUSTOMER_URL` are origins only; put your customer endpoint path in `CUSTOMER_LOOKUP_PATH`. The 25 ms wait is an example latency/batching tradeoff; the default is 300 ms, and `0s` disables intentional collection delay.

Send through this gateway from the repository root using your actual Convey key:

```sh
export GATEWAY_URL=http://127.0.0.1:8080
export CONVEY_API_KEY='YOUR_CONVEY_DEVELOPER_OR_ORG_ADMIN_KEY'
REQUEST_KEY=real-order-001 bun apps/gateway/examples/send.ts
```

This submits to the real Convey service. Replace the sample profiles with your intended test recipients before expecting delivery; `example.test` addresses are synthetic. HTTP 202 means accepted, not delivered. Read status using the returned ID:

```sh
curl "$GATEWAY_URL/v1/messages/$MESSAGE_ID" \
  -H "Authorization: Bearer $CONVEY_API_KEY"
```

### What the customer endpoint receives

Test the example endpoint directly:

```sh
curl http://127.0.0.1:4000/v1/customers/resolve \
  -H 'Authorization: Bearer local-directory-demo-token' \
  -H 'Content-Type: application/json' \
  -H 'X-Convey-Tenant-Id: demo-tenant' \
  -H 'X-Convey-Team: orders' \
  -H 'X-Convey-Sandbox: false' \
  -d '{"tenantId":"demo-tenant","team":"orders","isSandbox":false,"userIds":["alice","bob"]}'
```

A successful response has this shape:

```json
{
  "customers": [
    {
      "tenantId": "demo-tenant",
      "team": "orders",
      "isSandbox": false,
      "userId": "alice",
      "recipients": {"email": "alice@example.test", "phone": "+12025550101"}
    },
    {
      "tenantId": "demo-tenant",
      "team": "orders",
      "isSandbox": false,
      "userId": "bob",
      "recipients": {"email": "bob@example.test", "phone": "+12025550102"}
    }
  ]
}
```

Return only requested users, exactly once each, with matching scope. Omit missing users from a successful 200 response; the batcher can then fail only submissions that depend on those missing users. Return `{"customers":[]}` if none are found. A whole-response 404 fails that entire lookup chunk. Malformed JSON, duplicate/extra users, scope mismatches, and other unsuccessful statuses fail the lookup.

The gateway sends at most 100 unique user IDs in each customer call. One application bulk submission may contain up to 500 messages. Multiple application submissions in the same scope may share customer lookups; their Convey submissions remain separate.

## 4. Connect an existing single-user endpoint

If your customer service already exposes one profile per GET, restart the gateway with these settings instead:

```sh
cd apps/gateway
CONVEY_URL=http://127.0.0.1:3000 \
CUSTOMER_URL=http://127.0.0.1:4000 \
CUSTOMER_TOKEN=local-directory-demo-token \
CUSTOMER_LOOKUP_MODE=single \
CUSTOMER_LOOKUP_PATH='/v1/customers/{userId}' \
CUSTOMER_BATCH_WAIT=0s \
GATEWAY_LISTEN=127.0.0.1:8080 \
go run ./cmd/gateway
```

The application sends exactly the same single or bulk messages. The gateway now calls:

```sh
curl 'http://127.0.0.1:4000/v1/customers/alice?team=orders' \
  -H 'Authorization: Bearer local-directory-demo-token' \
  -H 'X-Convey-Tenant-Id: demo-tenant' \
  -H 'X-Convey-Team: orders' \
  -H 'X-Convey-Sandbox: false'
```

Return a single customer object from the previous response (no `customers` wrapper), or 404 for a missing user. The path must contain `{userId}` exactly once. For example, an existing `/internal/profiles/{userId}` endpoint can be selected with `CUSTOMER_LOOKUP_PATH` if it implements the same request/response contract. The gateway URL-escapes the ID and supplies the team query and verified scope headers. At most eight single lookups run concurrently within one adapter resolution.

## 5. Adapt a different API or database

Changing `CUSTOMER_LOOKUP_PATH` changes only the URL. It cannot map an arbitrary response such as `{"data":{"email_address":"..."}}` into the required recipient object.

Choose the smallest integration that fits your service:

- Add a private endpoint to your existing customer service matching the bulk contract above. This keeps the gateway unchanged and generally needs fewer HTTP calls.
- Adapt `internal/customer/http.go` to translate your existing endpoint's envelope and field names, retaining its verified-scope and requested-ID checks.
- Implement `internal/customer.Resolver` for a database, gRPC client, or other protocol and replace the provider registered in `cmd/gateway/main.go`.

For the third option, a provider in `internal/gateway` can keep the production batcher around your adapter:

```go
// DirectoryResolver is your implementation of customer.Resolver.
func NewDirectoryResolver(cfg Config, directory *DirectoryClient) customer.Resolver {
    adapter := &DirectoryResolver{Client: directory}
    return customer.NewBatcher(adapter, cfg.BatchWait)
}
```

Register your directory client constructor and `gateway.NewDirectoryResolver` with `fx.Provide` **in place of** `gateway.NewResolver`; keep the existing config, outbound client, app, and lifecycle providers. `DirectoryClient` and `DirectoryResolver` are placeholders for your integration, not supplied SDK types. If your client owns connections, give it an Fx shutdown hook.

The implementation must honor context deadlines and resolve only the verified `customer.Scope`. Return recipients keyed by requested user ID. Return partial found results with `customer.ErrNotFound` for missing users; other errors fail the chunk. Keep the batcher for deduplication, concurrency limits, cancellation handling, and clean shutdown. Do not retain contacts in a cross-request cache unless you deliberately design its freshness and isolation policy.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| 401 / 403 before customer lookup | The application's Convey key, its role, and any supplied message team. |
| 502 `CUSTOMER_UNAVAILABLE` | Customer origin/path/token, JSON shape, returned scope, and endpoint status. Test the endpoint with the curl above. |
| 422 `RECIPIENT_NOT_FOUND` | The requested ID exists within the credential's exact scope. |
| 422 `RECIPIENT_MISSING` | The profile contains every channel's required field, including fallback/cascade channels. |
| Unexpected 300 ms delay | Set `CUSTOMER_BATCH_WAIT` to match your latency target. |
| Docker cannot reach either service | Use service DNS names on a shared Docker network, not container-local `localhost`. See [Docker usage](USAGE.md#connect-an-existing-service). |

See [message examples](USAGE.md) for channel combinations, explicit overrides, fallback/cascade, and retry semantics; see the [recipient field map](USAGE.md#recipient-fields) for WhatsApp, Telegram, Slack, FCM, and APNs.
