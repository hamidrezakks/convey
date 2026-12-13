package simulator

import (
	"crypto/sha256"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
)

func send(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func (h *Harness) customerHandler(w http.ResponseWriter, r *http.Request) {
	h.lookupRequests.Add(1)
	if r.Header.Get("Authorization") != "Bearer mock-directory-secret" || r.Header.Get("X-Convey-Tenant-Id") != "demo-tenant" || r.Header.Get("X-Convey-Team") != "orders" {
		h.faults.Add(1)
		send(w, 403, map[string]string{"error": "scope violation"})
		return
	}
	scope := customer.Scope{TenantID: "demo-tenant", Team: "orders", Sandbox: r.Header.Get("X-Convey-Sandbox") == "true"}
	var ids []string
	if r.Method == "POST" {
		var b struct {
			customer.Scope
			UserIDs []string `json:"userIds"`
		}
		if json.NewDecoder(r.Body).Decode(&b) != nil || b.Scope != scope {
			h.faults.Add(1)
			w.WriteHeader(400)
			return
		}
		ids = b.UserIDs
	} else {
		ids = []string{strings.TrimPrefix(r.URL.Path, "/v1/customers/")}
	}
	records := []map[string]any{}
	for _, id := range ids {
		h.lookupUsers.Add(1)
		switch id {
		case "unavailable":
			w.WriteHeader(503)
			return
		case "malformed":
			_, _ = w.Write([]byte(`{"broken":`))
			return
		case "slow":
			select {
			case <-r.Context().Done():
				return
			case <-time.After(2 * time.Second):
			}
			w.WriteHeader(504)
			return
		}
		h.mu.Lock()
		recipient, ok := h.customers[id]
		h.mu.Unlock()
		if id == "wrong-scope" {
			ok = true
			recipient = customer.Recipients{"email": json.RawMessage(`"wrong@example.test"`)}
		}
		if !ok {
			w.WriteHeader(404)
			return
		}
		tenant := scope.TenantID
		if id == "wrong-scope" {
			tenant = "other-tenant"
		}
		records = append(records, map[string]any{"tenantId": tenant, "team": scope.Team, "isSandbox": scope.Sandbox, "userId": id, "recipients": recipient})
	}
	if r.Method == "POST" {
		send(w, 200, map[string]any{"customers": records})
	} else {
		send(w, 200, records[0])
	}
}
func (h *Harness) conveyHandler(w http.ResponseWriter, r *http.Request) {
	h.conveyRequests.Add(1)
	key := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if key == "" {
		key = r.Header.Get("X-API-Key")
	}
	if key != "demo-key" && key != "sandbox-key" && key != "readonly-key" {
		w.WriteHeader(401)
		return
	}
	sandbox := key == "sandbox-key" || r.Header.Get("X-Convey-Sandbox") == "true"
	role := "DEVELOPER"
	if key == "readonly-key" {
		role = "AUDITOR"
	}
	if r.URL.Path == "/v1/auth/session" {
		send(w, 200, map[string]any{"tenantId": "demo-tenant", "team": "orders", "role": role, "isSandbox": sandbox})
		return
	}
	path := strings.TrimSuffix(r.URL.Path, "/")
	if path == "/v1/messages" || path == "/v1/messages/bulk" {
		if r.Method != "POST" {
			w.WriteHeader(405)
			return
		}
		h.submissions.Add(1)
		b, err := io.ReadAll(io.LimitReader(r.Body, 4<<20))
		if err != nil {
			w.WriteHeader(400)
			return
		}
		var items []json.RawMessage
		if path == "/v1/messages" {
			items = []json.RawMessage{b}
		} else if len(b) > 0 && b[0] == '[' {
			_ = json.Unmarshal(b, &items)
		} else {
			var envelope struct {
				Messages []json.RawMessage `json:"messages"`
			}
			_ = json.Unmarshal(b, &envelope)
			items = envelope.Messages
		}
		responses := []map[string]string{}
		h.mu.Lock()
		defer h.mu.Unlock()
		for _, body := range items {
			var m map[string]json.RawMessage
			if json.Unmarshal(body, &m) != nil {
				w.WriteHeader(400)
				return
			}
			var idempotency string
			_ = json.Unmarshal(m["idempotencyKey"], &idempotency)
			encoded, _ := json.Marshal(m)
			hash := sha256.Sum256(encoded)
			scopeKey := fmt.Sprintf("%t:%s", sandbox, idempotency)
			id, exists := h.keys[scopeKey]
			if exists && h.messages[id].Hash != hash {
				send(w, 409, map[string]string{"error": "idempotency conflict"})
				return
			}
			if !exists {
				id = fmt.Sprintf("msg_%026d", len(h.messages)+1)
				h.keys[scopeKey] = id
				h.messages[id] = stored{Body: encoded, Hash: hash, ID: id}
			}
			responses = append(responses, map[string]string{"messageId": id, "state": "accepted"})
		}
		if path == "/v1/messages" {
			send(w, 202, responses[0])
		} else {
			send(w, 202, map[string]any{"total": len(responses), "items": responses})
		}
		return
	}
	if path == "/v1/messages/mock-rate-limit" {
		w.Header().Set("Retry-After", "2")
		send(w, 429, map[string]string{"error": "mock throttling"})
		return
	}
	if r.Method == "GET" && strings.HasPrefix(path, "/v1/messages/") {
		h.mu.Lock()
		m, ok := h.messages[strings.TrimPrefix(path, "/v1/messages/")]
		h.mu.Unlock()
		if !ok {
			w.WriteHeader(404)
			return
		}
		send(w, 200, map[string]string{"messageId": m.ID, "state": "accepted"})
		return
	}
	send(w, 200, map[string]string{"mock": "passthrough", "method": r.Method, "path": r.URL.Path})
}
