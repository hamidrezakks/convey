package gateway

import (
	"bytes"
	"context"
	"testing"

	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
)

func BenchmarkEnrichment(b *testing.B) {
	message := []byte(`{"userId":"alice","idempotencyKey":"order-1","team":"orders","category":"transactional","country":"US","channels":[{"channel":"email","content":{"subject":"Order confirmed","text":"Thank you"}},{"channel":"sms","content":{"text":"Order confirmed"}}],"metadata":{"large":9007199254740993}}`)
	messages := make([][]byte, 100)
	for i := range messages {
		messages[i] = message
	}
	bulk := append([]byte(`{"messages":[`), bytes.Join(messages, []byte{','})...)
	bulk = append(bulk, ']', '}')
	resolver := resolverFunc(func(_ context.Context, _ customer.Scope, ids []string) (map[string]customer.Recipients, error) {
		return map[string]customer.Recipients{"alice": {"email": json.RawMessage(`"alice@example.test"`), "phone": json.RawMessage(`"+12025550101"`)}}, nil
	})
	scope := customer.Scope{TenantID: "tenant", Team: "orders"}
	for _, tc := range []struct {
		name string
		body []byte
		bulk bool
	}{{"single", message, false}, {"bulk100", bulk, true}} {
		b.Run(tc.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				if _, err := enrich(context.Background(), resolver, scope, tc.body, tc.bulk); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func TestEnrichmentPreservesBulkEnvelope(t *testing.T) {
	body := []byte(`{"messages":[{"userId":"alice","idempotencyKey":"test","channels":[{"channel":"email","content":{"subject":"<hello>","nested":{"large":9007199254740993}}}],"recipients":{"email":"alice@example.test"}}],"extra":{"number":9007199254740993,"text":"<>&"}}`)
	resolver := resolverFunc(func(context.Context, customer.Scope, []string) (map[string]customer.Recipients, error) {
		t.Fatal("complete recipient must skip lookup")
		return nil, nil
	})
	got, err := enrich(context.Background(), resolver, customer.Scope{TenantID: "tenant", Team: "orders"}, body, true)
	if err != nil {
		t.Fatal(err)
	}
	var before, after map[string]json.RawMessage
	if err := json.Unmarshal(body, &before); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(got, &after); err != nil {
		t.Fatal(err)
	}
	var extra struct {
		Number json.RawMessage
		Text   string
	}
	if err := json.Unmarshal(after["extra"], &extra); err != nil {
		t.Fatal(err)
	}
	if string(extra.Number) != "9007199254740993" || extra.Text != "<>&" {
		t.Fatalf("envelope fields changed: %s", got)
	}
	var messages []struct {
		Channels []struct {
			Content struct {
				Subject string
				Nested  struct{ Large json.RawMessage }
			}
		}
	}
	if err := json.Unmarshal(after["messages"], &messages); err != nil {
		t.Fatal(err)
	}
	if len(messages) != 1 || len(messages[0].Channels) != 1 || messages[0].Channels[0].Content.Subject != "<hello>" || string(messages[0].Channels[0].Content.Nested.Large) != "9007199254740993" {
		t.Fatalf("channel content changed: %s", got)
	}
}

func TestChannelDiscriminatorCase(t *testing.T) {
	for _, body := range []string{
		`{"channels":[{"channel":"email","Channel":"sms"}]}`,
		`{"channels":[{"channel":"email"}],"fallback":{"Rules":[{"Send":[{"channel":"email","Channel":"sms"}]}]}}`,
		`{"channels":[{"channel":"email"}],"cascade":{"Steps":[{"channel":"email","Channel":"sms"}]}}`,
	} {
		var m object
		if err := json.Unmarshal([]byte(body), &m); err != nil {
			t.Fatal(err)
		}
		got, err := new(enrichmentScratch).required(m)
		if err != nil || len(got) != 1 || got[0] != "email" {
			t.Fatalf("%s: got %v, %v", body, got, err)
		}
	}
}

func TestStringFieldAllocationBudget(t *testing.T) {
	input := json.RawMessage(`"alice@example.test"`)
	var got string
	n := testing.AllocsPerRun(100, func() { got = str(input) })
	if n > 1 {
		t.Fatalf("string field allocated %g times; want one owned copy", n)
	}
	clear(input)
	if got != "alice@example.test" {
		t.Fatal("string aliases input")
	}
}

func TestScratchResetClearsRequestData(t *testing.T) {
	s := &enrichmentScratch{
		batch: messageBatch{messages: []object{{"secret": json.RawMessage(`"first"`)}, {"secret": json.RawMessage(`"second"`)}}, envelope: object{"secret": json.RawMessage(`"envelope"`)}},
		plans: []recipientPlan{{userID: "alice", contact: customer.Recipients{"email": json.RawMessage(`"alice@example.test"`)}, missing: []string{"email"}, encoded: []byte(`"secret"`)}, {userID: "bob"}},
		ids:   []string{"alice", "bob"}, channels: []deliveryChannel{{Channel: json.RawMessage(`"email"`)}, {Channel: json.RawMessage(`"sms"`)}}, fields: []string{"email", "phone"},
	}
	// A shorter decode can leave data beyond the visible slice length.
	s.batch.messages = s.batch.messages[:1]
	s.plans = s.plans[:1]
	s.ids = s.ids[:1]
	s.channels = s.channels[:1]
	s.fields = s.fields[:1]
	s.reset()
	for _, m := range s.batch.messages[:cap(s.batch.messages)] {
		if len(m) != 0 {
			t.Fatal("message data retained")
		}
	}
	if len(s.batch.envelope) != 0 {
		t.Fatal("envelope retained")
	}
	for _, p := range s.plans[:cap(s.plans)] {
		for _, v := range p.encoded[:cap(p.encoded)] {
			if v != 0 {
				t.Fatal("serialized recipients retained")
			}
		}
		if p.userID != "" || len(p.contact) != 0 {
			t.Fatal("recipient data retained")
		}
		for _, v := range p.missing[:cap(p.missing)] {
			if v != "" {
				t.Fatal("missing fields retained")
			}
		}
	}
	for _, v := range s.ids[:cap(s.ids)] {
		if v != "" {
			t.Fatal("ID retained")
		}
	}
	for _, v := range s.channels[:cap(s.channels)] {
		if v.Channel != nil {
			t.Fatal("channel retained")
		}
	}
	for _, v := range s.fields[:cap(s.fields)] {
		if v != "" {
			t.Fatal("field retained")
		}
	}
}

func TestScratchDiscardsOversizedContainers(t *testing.T) {
	s := &enrichmentScratch{batch: messageBatch{messages: make([]object, maxScratchMessages+1)}}
	s.reset()
	if s.batch.messages != nil {
		t.Fatal("oversized batch retained")
	}
	large := make(object)
	for i := range maxScratchFields + 1 {
		large[string(rune('A'+i))] = json.RawMessage(`true`)
	}
	s.batch.messages = []object{large}
	s.reset()
	if s.batch.messages[0] != nil {
		t.Fatal("oversized map retained")
	}
}

func TestEnrichmentOutputOwnsStorage(t *testing.T) {
	resolver := resolverFunc(func(context.Context, customer.Scope, []string) (map[string]customer.Recipients, error) {
		t.Fatal("unexpected lookup")
		return nil, nil
	})
	body := []byte(`{"userId":"alice","idempotencyKey":"a","channels":[{"channel":"email"}],"recipients":{"email":"alice@example.test"},"secret":"keep"}`)
	output, err := enrich(context.Background(), resolver, customer.Scope{Team: "orders"}, body, false)
	if err != nil {
		t.Fatal(err)
	}
	saved := bytes.Clone(output)
	clear(body)
	for range 20 {
		next, err := enrich(context.Background(), resolver, customer.Scope{Team: "orders"}, []byte(`{"userId":"bob","idempotencyKey":"b","channels":[{"channel":"sms"}],"recipients":{"phone":"+12025550101"}}`), false)
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Contains(next, []byte("alice")) || bytes.Contains(next, []byte("secret")) {
			t.Fatalf("stale request data: %s", next)
		}
	}
	if !bytes.Equal(output, saved) {
		t.Fatal("output aliases reused scratch")
	}
}

func TestChannelsDoNotCarryBetweenMessages(t *testing.T) {
	for _, raw := range []string{`[{}]`, `[{"Channel":"sms"}]`, `[null]`} {
		s := new(enrichmentScratch)
		if _, err := s.required(object{"channels": json.RawMessage(`[{"channel":"email"}]`)}); err != nil {
			t.Fatal(err)
		}
		if _, err := s.required(object{"channels": json.RawMessage(raw)}); err == nil {
			t.Fatalf("channel leaked into %s", raw)
		}
	}
}
