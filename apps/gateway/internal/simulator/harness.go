// Package simulator runs the real gateway against loopback-only mock services.
// It simulates acceptance and idempotency, not Convey workers or vendor delivery.
package simulator

import (
	"context"
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	"github.com/hamidrezakks/convey/apps/gateway/internal/gateway"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
)

//go:embed customers.json
var fixture []byte

type stored struct {
	Body json.RawMessage
	Hash [32]byte
	ID   string
}
type Harness struct {
	conveyRequests    atomic.Int64
	URL               string
	Mode              string
	directory, convey *httptest.Server
	app               *fiber.App
	listener          net.Listener
	client            *http.Client
	outboundClose     func()
	serveDone         chan error
	mu                sync.Mutex
	customers         map[string]customer.Recipients
	messages          map[string]stored
	keys              map[string]string
	lookupRequests    atomic.Int64
	lookupUsers       atomic.Int64
	submissions       atomic.Int64
	faults            atomic.Int64
	closed            sync.Once
}
type response struct {
	Status int
	Body   []byte
	Header http.Header
}

func Start(mode string) (*Harness, error) {
	if mode != "single" && mode != "bulk" {
		return nil, fmt.Errorf("unknown lookup mode %q", mode)
	}
	h := &Harness{Mode: mode, client: &http.Client{Timeout: 3 * time.Second}, messages: map[string]stored{}, keys: map[string]string{}, serveDone: make(chan error, 1)}
	if err := json.Unmarshal(fixture, &h.customers); err != nil {
		return nil, err
	}
	h.directory = httptest.NewServer(http.HandlerFunc(h.customerHandler))
	h.convey = httptest.NewServer(http.HandlerFunc(h.conveyHandler))
	path := "/v1/customers/{userId}"
	if mode == "bulk" {
		path = "/v1/customers/resolve"
	}
	cfg := gateway.Config{ConveyURL: h.convey.URL, CustomerURL: h.directory.URL, CustomerToken: "mock-directory-secret", CustomerMode: mode, CustomerPath: path, Timeout: time.Second, BatchWait: customer.BatchWait}
	out := gateway.NewClient()
	h.outboundClose = out.CloseIdleConnections
	resolver, err := gateway.NewResolver(cfg, out)
	if err != nil {
		h.Close()
		return nil, err
	}
	previousClose := h.outboundClose
	h.outboundClose = func() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if closer, ok := resolver.(interface{ Close(context.Context) error }); ok {
			_ = closer.Close(ctx)
		}
		previousClose()
	}
	h.app = gateway.NewApp(cfg, out, resolver)
	h.listener, err = net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		h.Close()
		return nil, err
	}
	h.URL = "http://" + h.listener.Addr().String()
	go func() { h.serveDone <- h.app.Listener(h.listener, fiber.ListenConfig{DisableStartupMessage: true}) }()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		r, e := h.do("GET", "/healthz", nil, "")
		if e == nil && r.Status == 200 {
			return h, nil
		}
		time.Sleep(10 * time.Millisecond)
	}
	h.Close()
	return nil, fmt.Errorf("gateway did not become ready")
}
func (h *Harness) Close() {
	h.closed.Do(func() {
		if h.app != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			_ = h.app.ShutdownWithContext(ctx)
			cancel()
		}
		if h.listener != nil {
			_ = h.listener.Close()
			select {
			case <-h.serveDone:
			case <-time.After(2 * time.Second):
			}
		}
		if h.directory != nil {
			h.directory.Close()
		}
		if h.convey != nil {
			h.convey.Close()
		}
		h.client.CloseIdleConnections()
		if h.outboundClose != nil {
			h.outboundClose()
		}
	})
}
