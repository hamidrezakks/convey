# Provider certification gates

A catalog entry is not a live delivery certificate. All adapters now accept configuration. Registration and live testing still require the correct vendor account. Seeding creates disabled entries and never overwrites existing credentials. Production sends require an explicit validated price in provider configuration: `pricing: { cost: number, currency: string }`; admin registration's `unitCost` and `baseCurrency` persist this configuration. Estimates are not invoice reconciliation.

The 20 outbound SMS entries in [the evidence file](provider-certification-evidence.json) support a single international recipient and plain text. Each entry points to its named fixture in [provider-outbound-sms.test.ts](../../apps/server/tests/provider-outbound-sms.test.ts). [Receipt tests](../../apps/server/tests/provider-sms-receipts.test.ts) verify signed gateway reports. Sendchamp supports its documented SMS webhook. MobiShastra defaults to the [Go client callback model](https://github.com/hekimapro/mobishastra/blob/8a8f948291a1b5df440a9ab8f484878dfe5f81f5/models.go#L77-L84) with an optional account override. Maqsam still requires an account mapping. [Ingress tests](../../apps/server/tests/receipt-reliability.test.ts) cover both using offline reports. iSendSMS requires a campaign lookup. Kannel requires a receipt URL for correlation. CM.com, iSendPro and SMS Central echo per-send references. A timeout or malformed acknowledgement leaves acceptance uncertain. Check the vendor console before resubmitting.

To enable an incomplete adapter, submit the implementation with vendor-specific offline contract fixtures covering:

1. Request URL, authentication, exact payload, recipient encoding and batch semantics.
2. Successful acceptance and malformed/partial responses without false success.
3. Permanent errors, throttling, timeout and uncertain acceptance.
4. Signed receipt verification, parsing, account correlation, duplicates and out-of-order events (or explicit evidence that receipts are unsupported).
5. The test file paths and vendor API version in `provider-certification-evidence.json`.

The readiness regression checks the original unavailable cohort against that evidence file. Generic adapter-shape tests cannot satisfy the gate. The full contract suite must pass before removing an adapter from the unavailable list.

Live certification additionally requires designated vendor test accounts and approved recipients, observed delivery receipts and pricing reconciliation against vendor records. No live certification is implied by fixture tests. Record live certification separately with date, API version, environment and redacted evidence.
