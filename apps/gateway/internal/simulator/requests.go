package simulator

import (
	"bufio"
	"bytes"
	"fmt"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"io"
	"net"
	"net/http"
	"strings"
	"time"
)

func (h *Harness) do(method, path string, payload any, key string) (response, error) {
	var b []byte
	if payload != nil {
		var err error
		b, err = json.Marshal(payload)
		if err != nil {
			return response{}, err
		}
	}
	req, err := http.NewRequest(method, h.URL+path, bytes.NewReader(b))
	if err != nil {
		return response{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	r, err := h.client.Do(req)
	if err != nil {
		return response{}, err
	}
	defer r.Body.Close()
	body, err := io.ReadAll(r.Body)
	return response{r.StatusCode, body, r.Header}, err
}
func message(id, key string) map[string]any {
	return map[string]any{"userId": id, "idempotencyKey": key, "category": "transactional", "country": "US", "channels": []any{map[string]any{"channel": "email", "content": map[string]string{"subject": "Mock notification", "text": "This is simulated."}}}}
}
func (h *Harness) count() int { h.mu.Lock(); defer h.mu.Unlock(); return len(h.messages) }
func (h *Harness) body(id string) map[string]any {
	h.mu.Lock()
	defer h.mu.Unlock()
	var m map[string]any
	_ = json.Unmarshal(h.messages[id].Body, &m)
	return m
}
func responseID(r response) string {
	var b struct {
		MessageID string `json:"messageId"`
	}
	_ = json.Unmarshal(r.Body, &b)
	return b.MessageID
}

// Send only headers for a body whose announced size exceeds the gateway limit.
// This verifies early rejection without racing a body writer against server close.
func (h *Harness) oversizedRequest() (int, error) {
	conn, err := net.DialTimeout("tcp", strings.TrimPrefix(h.URL, "http://"), time.Second)
	if err != nil {
		return 0, err
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(3 * time.Second))
	_, err = fmt.Fprintf(conn, "POST /v1/messages HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nAuthorization: Bearer demo-key\r\nContent-Length: %d\r\nConnection: close\r\n\r\n", (4<<20)+1)
	if err != nil {
		return 0, err
	}
	resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	_, err = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode, err
}
