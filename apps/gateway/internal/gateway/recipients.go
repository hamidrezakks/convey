package gateway

import (
	"errors"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"strings"
)

type object map[string]json.RawMessage

func str(v json.RawMessage) string { s, _ := json.String(v); return s }
func present(v json.RawMessage) bool {
	s := strings.TrimSpace(string(v))
	return s != "" && s != "null" && s != "\"\"" && s != "[]" && s != "{}"
}

type deliveryChannel struct {
	Channel json.RawMessage `json:"channel"`
}

var fields = map[string]string{"email": "email", "sms": "phone", "whatsapp": "whatsapp", "telegram": "telegramChatId", "slack": "slack", "fcm": "fcmTokens", "apns": "apnsTokens"}

func (s *enrichmentScratch) required(m object) ([]string, error) {
	// A decoder leaves omitted struct fields unchanged, including on null.
	// Clear before each message, not just between requests.
	clear(s.channels[:cap(s.channels)])
	channels := s.channels[:0]
	defer func() { s.channels = channels }()
	if json.UnmarshalExact(m["channels"], &channels) != nil || len(channels) == 0 {
		return nil, errors.New("channels must be a nonempty array")
	}
	if present(m["fallback"]) {
		var f struct {
			Rules []struct {
				Send json.RawMessage `json:"send"`
			} `json:"rules"`
		}
		if json.Unmarshal(m["fallback"], &f) != nil {
			return nil, errors.New("invalid fallback")
		}
		for _, r := range f.Rules {
			var send []deliveryChannel
			if len(r.Send) != 0 && json.UnmarshalExact(r.Send, &send) != nil {
				return nil, errors.New("invalid fallback")
			}
			channels = append(channels, send...)
		}
	}
	if present(m["cascade"]) {
		var c struct {
			Steps json.RawMessage `json:"steps"`
		}
		if json.Unmarshal(m["cascade"], &c) != nil {
			return nil, errors.New("invalid cascade")
		}
		var steps []deliveryChannel
		if len(c.Steps) != 0 && json.UnmarshalExact(c.Steps, &steps) != nil {
			return nil, errors.New("invalid cascade")
		}
		channels = append(channels, steps...)
	}
	seen := map[string]bool{}
	result := s.fields[:0]
	defer func() { s.fields = result }()
	for _, c := range channels {
		field, ok := fields[str(c.Channel)]
		if !ok {
			return nil, errors.New("unsupported channel")
		}
		if !seen[field] {
			seen[field] = true
			result = append(result, field)
		}
	}
	return result, nil
}

func validRecipient(field string, v json.RawMessage) bool {
	if !present(v) {
		return false
	}
	switch field {
	case "fcmTokens", "apnsTokens":
		var values []string
		if json.Unmarshal(v, &values) != nil || len(values) == 0 {
			return false
		}
		for _, v := range values {
			if strings.TrimSpace(v) == "" {
				return false
			}
		}
		return true
	case "slack":
		var s struct {
			ChannelID string `json:"channelId"`
		}
		return json.Unmarshal(v, &s) == nil && s.ChannelID != ""
	default:
		return strings.TrimSpace(str(v)) != ""
	}
}
