package gateway

import (
	"strings"
	"testing"
)

func TestAllowedRouteBoundaries(t *testing.T) {
	for _, tc := range []struct {
		method, path string
		want         bool
	}{
		{"GET", "/v1/messages/msg_123", true},
		{"GET", "/v1/messages/msg_123/trace", true},
		{"POST", "/v1/messages", true},
		{"POST", "/v1/messages/bulk", true},
		{"GET", "/v1/messages/", false},
		{"GET", "/v1/messages/msg_123/extra", false},
		{"GET", "/v1/messages//trace", false},
		{"GET", "/v1/messages/msg_123/trace/", false},
		{"GET", "/v1/admin/messages", false},
		{"HEAD", "/v1/messages/msg_123", false},
		{"get", "/v1/messages/msg_123", false},
	} {
		t.Run(tc.method+tc.path, func(t *testing.T) {
			if got := allowed(tc.method, tc.path); got != tc.want {
				t.Fatalf("allowed = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestAllowedDoesNotAllocate(t *testing.T) {
	for _, path := range []string{"/v1/messages", "/v1/webhooks/provider/status", "/v1/not-exposed"} {
		if n := testing.AllocsPerRun(100, func() { allowed("POST", path) }); n != 0 {
			t.Errorf("%s: %g allocations per route check, want zero", path, n)
		}
	}
}

func BenchmarkAllowed(b *testing.B) {
	for _, path := range []string{"/v1/messages", "/v1/webhooks/provider/status", "/v1/not-exposed"} {
		b.Run(path, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				allowed("POST", path)
			}
		})
	}
}

// Preserve the original match semantics while changing its allocation strategy.
func FuzzAllowedMatchesInventory(f *testing.F) {
	for method, patterns := range routes {
		for _, path := range patterns {
			f.Add(method, path)
			f.Add(method, path+"/")
		}
	}
	f.Fuzz(func(t *testing.T, method, path string) {
		want := false
		for _, pattern := range routes[method] {
			expected, actual := strings.Split(pattern, "/"), strings.Split(path, "/")
			if len(expected) != len(actual) {
				continue
			}
			match := true
			for i, part := range expected {
				if strings.HasPrefix(part, ":") {
					match = match && actual[i] != ""
				} else {
					match = match && part == actual[i]
				}
			}
			want = want || match
		}
		if got := allowed(method, path); got != want {
			t.Fatalf("%q %q: got %v, want %v", method, path, got, want)
		}
	})
}
