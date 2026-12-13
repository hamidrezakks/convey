package gateway

import (
	"context"
	"crypto/sha256"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
)

const (
	authCacheTTL      = 2 * time.Second
	authCacheCapacity = 4096
)

type authCacheEntry struct {
	scope   customer.Scope
	expires time.Time
}

type authFlight struct {
	done  chan struct{}
	scope customer.Scope
	err   error
}

var (
	authMu      sync.Mutex
	authEntries = make(map[[32]byte]authCacheEntry)
	authFlights = make(map[[32]byte]*authFlight)
)

func makeAuthCacheKey(conveyURL string, h http.Header) [32]byte {
	var buf [256]byte
	b := buf[:0]
	b = append(b, conveyURL...)
	for _, key := range []string{"Authorization", "X-API-Key", "X-Convey-Sandbox", "X-Convey-Environment"} {
		b = append(b, 0)
		b = append(b, h.Get(key)...)
	}
	return sha256.Sum256(b)
}

func authenticate(ctx context.Context, c fiber.Ctx, cfg Config, client *outbound.Client) (customer.Scope, error) {
	sanitized := headers(c)
	h := make(http.Header, 4)
	for _, key := range []string{"Authorization", "X-API-Key", "X-Convey-Sandbox", "X-Convey-Environment"} {
		if v := sanitized.Get(key); v != "" {
			h.Set(key, v)
		}
	}
	if h.Get("Authorization") == "" && h.Get("X-API-Key") == "" {
		return customer.Scope{}, &failure{401, "UNAUTHORIZED", "API credential required"}
	}

	cacheKey := makeAuthCacheKey(cfg.ConveyURL, h)
	now := time.Now()
	authMu.Lock()
	if entry, ok := authEntries[cacheKey]; ok && now.Before(entry.expires) {
		authMu.Unlock()
		return entry.scope, nil
	}
	if flight, ok := authFlights[cacheKey]; ok {
		authMu.Unlock()
		select {
		case <-flight.done:
			return flight.scope, flight.err
		case <-ctx.Done():
			return customer.Scope{}, ctx.Err()
		}
	}
	flight := &authFlight{done: make(chan struct{})}
	authFlights[cacheKey] = flight
	authMu.Unlock()

	scope, err := verifySessionUpstream(ctx, cfg, client, h)

	authMu.Lock()
	delete(authFlights, cacheKey)
	if err == nil {
		if len(authEntries) >= authCacheCapacity {
			for k, v := range authEntries {
				if now.After(v.expires) {
					delete(authEntries, k)
				}
			}
			if len(authEntries) >= authCacheCapacity {
				clear(authEntries)
			}
		}
		authEntries[cacheKey] = authCacheEntry{scope: scope, expires: time.Now().Add(authCacheTTL)}
	}
	flight.scope = scope
	flight.err = err
	close(flight.done)
	authMu.Unlock()

	return scope, err
}

func verifySessionUpstream(ctx context.Context, cfg Config, client *outbound.Client, h http.Header) (customer.Scope, error) {
	resp, err := request(ctx, client, cfg, "GET", "/v1/auth/session", h, nil)
	if err != nil {
		return customer.Scope{}, err
	}
	defer resp.Release()
	b := resp.Body()
	if resp.StatusCode == 401 || resp.StatusCode == 403 {
		return customer.Scope{}, &failure{resp.StatusCode, "UNAUTHORIZED", "credential rejected"}
	}
	if resp.StatusCode != 200 {
		return customer.Scope{}, errors.New("auth unavailable")
	}
	var identity struct {
		customer.Scope
		Role string `json:"role"`
	}
	if json.Unmarshal(b, &identity) != nil || identity.TenantID == "" || identity.Team == "" {
		return customer.Scope{}, errors.New("invalid auth identity")
	}
	if identity.Role != "DEVELOPER" && identity.Role != "ORG_ADMIN" {
		return customer.Scope{}, &failure{403, "FORBIDDEN", "credential does not permit message submission"}
	}
	return identity.Scope, nil
}

