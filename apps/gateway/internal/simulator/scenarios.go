package simulator

import (
	"context"
	"fmt"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"io"
	"sync"
)

// Run checks real HTTP round trips through the actual Fiber gateway in both modes.
func Run(ctx context.Context, out io.Writer) error {
	for _, mode := range []string{"single", "bulk"} {
		h, err := Start(mode)
		if err != nil {
			return err
		}
		err = h.scenarios(ctx, out)
		h.Close()
		if err != nil {
			return fmt.Errorf("%s: %w", mode, err)
		}
	}
	return nil
}
func (h *Harness) scenarios(ctx context.Context, out io.Writer) error {
	checks := 0
	check := func(name string, condition bool) error {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if !condition {
			return fmt.Errorf("scenario failed: %s", name)
		}
		checks++
		fmt.Fprintf(out, "PASS [%s] %s\n", h.Mode, name)
		return nil
	}
	submit := func(m map[string]any) (response, error) { return h.do("POST", "/v1/messages", m, "demo-key") }
	r, err := submit(message("alice", "single"))
	if err != nil {
		return err
	}
	if err = check("single lookup and acceptance", r.Status == 202); err != nil {
		return err
	}
	id := responseID(r)
	recipients := h.body(id)["recipients"].(map[string]any)
	if err = check("resolved address forwarded", recipients["email"] == "alice@example.test"); err != nil {
		return err
	}
	again, err := submit(message("alice", "single"))
	if err != nil {
		return err
	}
	if err = check("identical retry reuses acceptance", again.Status == 202 && responseID(again) == id && h.count() == 1); err != nil {
		return err
	}
	status, err := h.do("GET", "/v1/messages/"+id, nil, "demo-key")
	if err != nil {
		return err
	}
	if err = check("status API passthrough", status.Status == 200 && responseID(status) == id); err != nil {
		return err
	}
	h.mu.Lock()
	h.customers["alice"]["email"] = json.RawMessage(`"changed@example.test"`)
	h.mu.Unlock()
	changed, err := submit(message("alice", "single"))
	if err != nil {
		return err
	}
	if err = check("changed profile conflicts without duplicate", changed.Status == 409 && h.count() == 1); err != nil {
		return err
	}
	m := message("missing", "explicit")
	m["recipients"] = map[string]string{"email": "override@example.test"}
	lookups := h.lookupRequests.Load()
	r, err = submit(m)
	if err != nil {
		return err
	}
	if err = check("explicit address skips customer lookup", r.Status == 202 && h.lookupRequests.Load() == lookups); err != nil {
		return err
	}
	m = message("alice", "all-channels")
	channels := []any{}
	for _, channel := range []string{"email", "sms", "whatsapp", "telegram", "slack", "fcm", "apns"} {
		content := map[string]string{"text": "mock"}
		if channel == "email" {
			content["subject"] = "Mock email"
		}
		if channel == "fcm" || channel == "apns" {
			content = map[string]string{"title": "Mock push", "body": "Simulated notification"}
		}
		channels = append(channels, map[string]any{"channel": channel, "content": content})
	}
	m["channels"] = channels
	r, err = submit(m)
	if err != nil {
		return err
	}
	if err = check("all seven recipient fields", r.Status == 202 && len(h.body(responseID(r))["recipients"].(map[string]any)) == 7); err != nil {
		return err
	}
	m = message("bob", "fallback")
	m["fallback"] = map[string]any{"rules": []any{map[string]any{"when": map[string]string{"channel": "email", "event": "failed"}, "send": []any{map[string]any{"channel": "sms", "content": map[string]string{"text": "mock fallback"}}}}}}
	r, err = submit(m)
	if err != nil {
		return err
	}
	if err = check("fallback phone enrichment", r.Status == 202 && h.body(responseID(r))["recipients"].(map[string]any)["phone"] == "+12025550102"); err != nil {
		return err
	}
	m = message("bob", "cascade")
	m["cascade"] = map[string]any{"enabled": true, "steps": []any{map[string]any{"channel": "email"}, map[string]any{"channel": "sms", "condition": "if_undelivered"}}}
	r, err = submit(m)
	if err != nil {
		return err
	}
	if err = check("cascade phone enrichment", r.Status == 202 && h.body(responseID(r))["recipients"].(map[string]any)["phone"] == "+12025550102"); err != nil {
		return err
	}
	before := h.lookupUsers.Load()
	batch := []any{message("bob", "bulk-1"), message("bob", "bulk-2"), message("alice", "bulk-3")}
	r, err = h.do("POST", "/v1/messages/bulk", map[string]any{"messages": batch}, "demo-key")
	if err != nil {
		return err
	}
	if err = check("bulk deduplicates customer IDs", r.Status == 202 && h.lookupUsers.Load()-before == 2); err != nil {
		return err
	}
	r, err = h.do("POST", "/v1/messages/bulk", []any{message("bob", "bare-bulk")}, "demo-key")
	if err != nil {
		return err
	}
	if err = check("bare-array bulk request", r.Status == 202); err != nil {
		return err
	}
	before = h.submissions.Load()
	r, err = h.do("POST", "/v1/messages/bulk", map[string]any{"messages": []any{message("alice", "must-not-send"), message("missing", "missing")}}, "demo-key")
	if err != nil {
		return err
	}
	if err = check("failed bulk lookup forwards nothing", r.Status == 422 && h.submissions.Load() == before); err != nil {
		return err
	}
	for _, test := range []struct {
		id     string
		status int
	}{{"missing", 422}, {"unavailable", 502}, {"malformed", 502}, {"wrong-scope", 502}, {"slow", 502}} {
		before = h.submissions.Load()
		r, err = submit(message(test.id, "fault-"+test.id))
		if err != nil {
			return err
		}
		if err = check("customer fault: "+test.id, r.Status == test.status && h.submissions.Load() == before); err != nil {
			return err
		}
	}
	for _, key := range []string{"", "invalid-key", "readonly-key"} {
		before = h.lookupRequests.Load()
		r, err = h.do("POST", "/v1/messages", message("alice", "unauthorized"), key)
		if err != nil {
			return err
		}
		want := 401
		if key == "readonly-key" {
			want = 403
		}
		if err = check("rejected credential: "+key, r.Status == want && h.lookupRequests.Load() == before); err != nil {
			return err
		}
	}
	m = message("alice", "other-team")
	m["team"] = "other"
	before = h.lookupRequests.Load()
	r, err = submit(m)
	if err != nil {
		return err
	}
	if err = check("cross-team rejected before lookup", r.Status == 403 && h.lookupRequests.Load() == before); err != nil {
		return err
	}
	r, err = h.do("POST", "/v1/messages", message("alice", "single"), "sandbox-key")
	if err != nil {
		return err
	}
	if err = check("sandbox scope has separate acceptance", r.Status == 202 && responseID(r) != id); err != nil {
		return err
	}
	r, err = h.do("GET", "/v1/admin/providers", nil, "demo-key")
	if err != nil {
		return err
	}
	if err = check("admin APIs blocked", r.Status == 404); err != nil {
		return err
	}
	r, err = h.do("GET", "/v1/messages/mock-rate-limit", nil, "demo-key")
	if err != nil {
		return err
	}
	if err = check("upstream throttling preserved", r.Status == 429 && r.Header.Get("Retry-After") == "2"); err != nil {
		return err
	}
	// Exercise concurrent network submissions against one shared gateway and pool.
	beforeOversized := h.conveyRequests.Load()
	oversizedStatus, oversizeErr := h.oversizedRequest()
	if oversizeErr != nil {
		return oversizeErr
	}
	if err = check("real HTTP oversized body returns 413", oversizedStatus == 413 && h.conveyRequests.Load() == beforeOversized); err != nil {
		return err
	}
	beforeCount := h.count()
	beforeLookups := h.lookupRequests.Load()
	var concurrent sync.WaitGroup
	failures := make(chan error, 40)
	for i := range 40 {
		concurrent.Go(func() {
			reply, err := submit(message("bob", fmt.Sprintf("concurrent-%d", i)))
			if err != nil {
				failures <- err
			} else if reply.Status != 202 {
				failures <- fmt.Errorf("concurrent status %d", reply.Status)
			}
		})
	}
	concurrent.Wait()
	close(failures)
	for err := range failures {
		return err
	}
	if err = check("40 concurrent HTTP submissions", h.count() == beforeCount+40); err != nil {
		return err
	}
	if err = check("concurrent lookups coalesced", h.lookupRequests.Load()-beforeLookups < 40); err != nil {
		return err
	}
	fmt.Fprintf(out, "%s: 40 concurrent requests used %d customer HTTP calls\n", h.Mode, h.lookupRequests.Load()-beforeLookups)
	if err = check("no customer scope/credential violations", h.faults.Load() == 0); err != nil {
		return err
	}
	fmt.Fprintf(out, "%s: %d scenarios passed; %d simulated acceptances, zero vendor sends\n", h.Mode, checks, h.count())
	return nil
}
