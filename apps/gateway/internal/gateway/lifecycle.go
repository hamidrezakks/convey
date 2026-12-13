package gateway

import (
	"context"
	"errors"
	"log/slog"
	"net"

	"github.com/gofiber/fiber/v3"
	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
	"go.uber.org/fx"
)

func RegisterLifecycle(lc fx.Lifecycle, app *fiber.App, cfg Config, client *outbound.Client, resolver customer.Resolver, shutdown fx.Shutdowner) {
	var listener net.Listener
	lc.Append(fx.Hook{OnStart: func(ctx context.Context) error {
		var err error
		listener, err = net.Listen("tcp", cfg.Listen)
		if err != nil {
			return err
		}
		go func() {
			if err := app.Listener(listener, fiber.ListenConfig{DisableStartupMessage: true}); err != nil && !errors.Is(err, net.ErrClosed) {
				slog.Error("gateway listener stopped")
				_ = shutdown.Shutdown(fx.ExitCode(1))
			}
		}()
		return nil
	}, OnStop: func(ctx context.Context) error {
		err := app.ShutdownWithContext(ctx)
		_ = listener.Close()
		if closer, ok := resolver.(interface{ Close(context.Context) error }); ok {
			err = errors.Join(err, closer.Close(ctx))
		}
		client.CloseIdleConnections()
		return err
	}})
}
