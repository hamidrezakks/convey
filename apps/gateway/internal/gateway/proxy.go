package gateway

import (
	"context"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
)

func request(ctx context.Context, client *outbound.Client, cfg Config, method, path string, h http.Header, body []byte) (*outbound.Response, error) {
	limit := outbound.ProxyLimit
	if path == "/v1/auth/session" {
		limit = outbound.AuthLimit
	}
	return client.Request(ctx, method, strings.TrimRight(cfg.ConveyURL, "/")+path, h, body, limit)
}
func relay(c fiber.Ctx, resp *outbound.Response) error {
	defer resp.Release()
	stripHop(resp.Header)
	resp.Header.Del("Content-Length")
	for k, values := range resp.Header {
		for _, v := range values {
			c.Response().Header.Add(k, v)
		}
	}
	c.Status(resp.StatusCode)
	c.Response().SetBody(resp.Body())
	return nil
}
