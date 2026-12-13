package gateway

import (
	"context"
	"mime"

	"github.com/gofiber/fiber/v3"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
)

func handle(c fiber.Ctx, cfg Config, client *outbound.Client, resolver customer.Resolver) error {
	path, err := canonical(string(c.Request().URI().PathOriginal()))
	if err != nil {
		return respond(c, err)
	}
	if !allowed(c.Method(), path) {
		return respond(c, &failure{404, "NOT_FOUND", "route not exposed by gateway"})
	}
	ctx, cancel := context.WithTimeout(c.Context(), cfg.Timeout)
	defer cancel()
	body := c.Request().Body()
	h := headers(c)
	if c.Method() == "POST" && (path == "/v1/messages" || path == "/v1/messages/bulk") {
		if encoding := c.Get("Content-Encoding"); encoding != "" && encoding != "identity" {
			return respond(c, &failure{415, "UNSUPPORTED_ENCODING", "message submissions require uncompressed JSON"})
		}
		mediaType, _, parseErr := mime.ParseMediaType(c.Get("Content-Type"))
		if parseErr != nil || mediaType != "application/json" {
			return respond(c, &failure{415, "UNSUPPORTED_MEDIA_TYPE", "message submissions require application/json"})
		}
		scope, err := authenticate(ctx, c, cfg, client)
		if err != nil {
			return respond(c, err)
		}
		body, err = enrich(ctx, resolver, scope, body, path == "/v1/messages/bulk")
		if err != nil {
			return respond(c, err)
		}
		h.Del("Content-Encoding")
		h.Del("Content-MD5")
		h.Del("Digest")
		h.Set("Content-Type", "application/json")
	}
	target := string(c.Request().URI().PathOriginal())
	if q := string(c.Request().URI().QueryString()); q != "" {
		target += "?" + q
	}
	resp, err := request(ctx, client, cfg, c.Method(), target, h, body)
	if err != nil {
		return respond(c, err)
	}
	return relay(c, resp)
}
