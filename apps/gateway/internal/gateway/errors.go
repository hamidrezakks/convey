package gateway

import (
	"errors"

	"github.com/gofiber/fiber/v3"
)

type failure struct {
	status        int
	code, message string
}

func (f *failure) Error() string   { return f.message }
func invalid(message string) error { return &failure{400, "INVALID_REQUEST", message} }
func respond(c fiber.Ctx, err error) error {
	var f *failure
	if !errors.As(err, &f) {
		f = &failure{502, "UPSTREAM_UNAVAILABLE", "upstream request failed"}
	}
	if f.status == 503 {
		c.Set("Retry-After", "1")
	}
	return c.Status(f.status).JSON(fiber.Map{"error": fiber.Map{"code": f.code, "message": f.message}})
}

// handleHTTPError gives Fiber parse errors the same envelope as gateway failures.
func handleHTTPError(c fiber.Ctx, err error) error {
	var httpError *fiber.Error
	if errors.As(err, &httpError) {
		return respond(c, &failure{httpError.Code, "HTTP_ERROR", httpError.Message})
	}
	return respond(c, err)
}
