package gateway

import (
	"log/slog"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/recover"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	"github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
)

func NewApp(cfg Config, client *outbound.Client, resolver customer.Resolver) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:      "Convey recipient gateway",
		BodyLimit:    4 << 20,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 20 * time.Second,
		IdleTimeout:  60 * time.Second,
		ErrorHandler: handleHTTPError,
		JSONEncoder:  jsoncodec.Marshal,
		JSONDecoder:  jsoncodec.Unmarshal,
	})
	app.Use(recover.New())
	app.Get("/healthz", func(c fiber.Ctx) error { return c.JSON(fiber.Map{"status": "ok"}) })
	// Readiness reports listener availability. Dependency failures surface on requests.
	app.Get("/readyz", func(c fiber.Ctx) error { return c.JSON(fiber.Map{"status": "ready"}) })
	// A terminal route, not middleware: Fiber traverses middleware on HTTP parse errors.
	app.All("/*", func(c fiber.Ctx) error {
		start := time.Now()
		err := handle(c, cfg, client, resolver)
		// Never log URLs, request bodies, credentials, user IDs, or customer addresses.
		slog.Debug("gateway request", "method", c.Method(), "status", c.Response().StatusCode(), "duration_ms", time.Since(start).Milliseconds())
		return err
	})
	return app
}
