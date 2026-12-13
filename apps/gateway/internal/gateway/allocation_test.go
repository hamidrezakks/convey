//go:build !race

package gateway

import (
	"context"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"testing"
)

// Race instrumentation deliberately drops pool entries and adds allocations.
// Repeated enrichment should not allocate fresh message/contact containers on
// every call. This bound leaves headroom for platform-specific codec internals.
func TestEnrichmentAllocationBudget(t *testing.T) {
	body := []byte(`{"userId":"alice","idempotencyKey":"order-1","team":"orders","channels":[{"channel":"email"},{"channel":"sms"}]}`)
	resolver := resolverFunc(func(context.Context, customer.Scope, []string) (map[string]customer.Recipients, error) {
		return map[string]customer.Recipients{"alice": {"email": json.RawMessage(`"alice@example.test"`), "phone": json.RawMessage(`"+12025550101"`)}}, nil
	})
	n := testing.AllocsPerRun(100, func() {
		if _, err := enrich(context.Background(), resolver, customer.Scope{Team: "orders"}, body, false); err != nil {
			t.Fatal(err)
		}
	})
	if n > 50 {
		t.Fatalf("enrichment allocates %g times; budget is 50", n)
	}
}
