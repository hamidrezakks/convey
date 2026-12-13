package gateway

import (
	"errors"
	"strings"

	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	"github.com/hamidrezakks/convey/apps/gateway/internal/outbound"
)

func NewClient() *outbound.Client { return outbound.New() }
func NewResolver(c Config, client *outbound.Client) (customer.Resolver, error) {
	if !strings.HasPrefix(c.CustomerPath, "/") || strings.HasPrefix(c.CustomerPath, "//") || strings.ContainsAny(c.CustomerPath, "?#\\") || strings.Contains(c.CustomerPath, "..") {
		return nil, errors.New("CUSTOMER_LOOKUP_PATH must be an absolute path")
	}
	if c.CustomerMode == "single" && strings.Count(c.CustomerPath, "{userId}") != 1 {
		return nil, errors.New("single lookup path must contain {userId} exactly once")
	}
	if c.CustomerMode == "bulk" && strings.Contains(c.CustomerPath, "{") {
		return nil, errors.New("bulk lookup path cannot have placeholders")
	}
	adapter := &customer.HTTP{Client: client, BaseURL: c.CustomerURL, Token: c.CustomerToken, Mode: c.CustomerMode, Path: c.CustomerPath}
	return customer.NewBatcher(adapter, c.BatchWait), nil
}
