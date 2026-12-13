package gateway

import (
	"bytes"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
)

// messageBatch preserves unknown fields and the caller's single/bulk envelope.
type messageBatch struct {
	messages   []object
	envelope   object
	bare, bulk bool
}

func (s *enrichmentScratch) decodeMessages(body []byte, bulk bool) (messageBatch, error) {
	b := &s.batch
	b.bulk = bulk
	if bulk {
		trimmed := bytes.TrimSpace(body)
		b.bare = len(trimmed) > 0 && trimmed[0] == '['
		if b.bare {
			if json.Unmarshal(body, &b.messages) != nil {
				return messageBatch{}, invalid("invalid bulk JSON")
			}
		} else {
			if json.Unmarshal(body, &b.envelope) != nil || json.Unmarshal(b.envelope["messages"], &b.messages) != nil {
				return messageBatch{}, invalid("invalid bulk JSON")
			}
		}
		if len(b.messages) < 1 || len(b.messages) > 500 {
			return messageBatch{}, invalid("bulk requires 1 to 500 messages")
		}
	} else {
		if cap(b.messages) == 0 {
			b.messages = make([]object, 1)
		} else {
			b.messages = b.messages[:1]
		}
		if json.Unmarshal(body, &b.messages[0]) != nil || b.messages[0] == nil {
			return messageBatch{}, invalid("invalid message JSON")
		}
	}
	return *b, nil
}

func (b messageBatch) encode() ([]byte, error) {
	if !b.bulk {
		return json.Marshal(b.messages[0])
	}
	if b.bare {
		return json.Marshal(b.messages)
	}
	envelope := make(map[string]any, len(b.envelope))
	for key, value := range b.envelope {
		envelope[key] = value
	}
	envelope["messages"] = b.messages
	return json.Marshal(envelope)
}
