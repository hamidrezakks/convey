package gateway

import (
	"net/url"
	"strings"
)

// routes mirrors the registered non-admin Convey API. Tests enforce inventory parity.
var routes = map[string][]string{
	"DELETE": {
		"/v1/sandbox/messages",
		"/v1/suppressions/:id",
		"/v1/webhook-subscriptions/:id",
	},
	"GET": {
		"/v1/auth/session",
		"/v1/batches",
		"/v1/batches/:batchId",
		"/v1/dlq",
		"/v1/messages/:messageId",
		"/v1/messages/:messageId/timeline",
		"/v1/messages/:messageId/trace",
		"/v1/sandbox/messages",
		"/v1/suppressions",
		"/v1/t/:token",
		"/v1/templates",
		"/v1/templates/:slug",
		"/v1/templates/partials",
		"/v1/webhook-subscriptions",
		"/v1/webhooks/:provider",
		"/v1/webhooks/:provider/inbound",
		"/v1/webhooks/:provider/incoming",
		"/v1/webhooks/:provider/status",
	},
	"POST": {
		"/v1/batches",
		"/v1/batches/:batchId/cancel",
		"/v1/batches/:batchId/pause",
		"/v1/batches/:batchId/resume",
		"/v1/dlq/replay",
		"/v1/dlq/replay-mutated",
		"/v1/messages",
		"/v1/messages/bulk",
		"/v1/messages/templates/preview",
		"/v1/receipts",
		"/v1/suppressions",
		"/v1/suppressions/bulk",
		"/v1/templates",
		"/v1/templates/:slug/publish",
		"/v1/templates/:slug/versions",
		"/v1/templates/partials",
		"/v1/templates/render",
		"/v1/webhook-subscriptions",
		"/v1/webhook-subscriptions/:id/test",
		"/v1/webhooks/:provider",
		"/v1/webhooks/:provider/inbound",
		"/v1/webhooks/:provider/incoming",
		"/v1/webhooks/:provider/status",
	},
}

func canonical(raw string) (string, error) {
	path, err := url.PathUnescape(raw)
	if err != nil {
		return "", invalid("invalid path")
	}
	// Encoded separators/dots and alternate normalization must not bypass route boundaries.
	if path != raw || strings.Contains(path, "\\") || strings.Contains(path, "//") {
		return "", invalid("noncanonical path")
	}
	path = strings.TrimSuffix(path, "/")
	for _, s := range strings.Split(path, "/") {
		if s == "." || s == ".." {
			return "", invalid("noncanonical path")
		}
	}
	return path, nil
}

// Compile the inventory once. Static paths use a direct lookup; parameterized
// routes compare segments without allocating slices on each request.
type methodRoutes struct {
	static  map[string]struct{}
	dynamic [][]string
}

var compiledRoutes = compileRoutes(routes)

func compileRoutes(inventory map[string][]string) map[string]methodRoutes {
	compiled := make(map[string]methodRoutes, len(inventory))
	for method, patterns := range inventory {
		group := methodRoutes{static: make(map[string]struct{}, len(patterns))}
		for _, pattern := range patterns {
			if strings.Contains(pattern, "/:") {
				group.dynamic = append(group.dynamic, strings.Split(pattern, "/"))
			} else {
				group.static[pattern] = struct{}{}
			}
		}
		compiled[method] = group
	}
	return compiled
}

func allowed(method, path string) bool {
	group := compiledRoutes[method]
	if _, ok := group.static[path]; ok {
		return true
	}
	for _, segments := range group.dynamic {
		if matchesRoute(segments, path) {
			return true
		}
	}
	return false
}

func matchesRoute(segments []string, path string) bool {
	for i, expected := range segments {
		segment, rest, more := strings.Cut(path, "/")
		if strings.HasPrefix(expected, ":") {
			if segment == "" {
				return false
			}
		} else if segment != expected {
			return false
		}
		if i == len(segments)-1 {
			return !more
		}
		if !more {
			return false
		}
		path = rest
	}
	return false
}
