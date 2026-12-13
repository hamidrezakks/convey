// Package jsoncodec owns the gateway's JSON policy. All application JSON I/O uses
// Sonic's standard-compatible configuration so map ordering, escaping, validation,
// and copied strings remain safe for idempotency and pooled upstream buffers.
package jsoncodec

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"

	"github.com/bytedance/sonic"
	"github.com/bytedance/sonic/encoder"
)

// RawMessage preserves unknown fields and large numbers without decoding them
// through float64. It remains interoperable with standard-library JSON callers.
type RawMessage = json.RawMessage

var codec = sonic.ConfigStd

var exactCodec = sonic.Config{
	EscapeHTML: true, SortMapKeys: true, CompactMarshaler: true,
	CopyString: true, ValidateString: true, CaseSensitive: true,
}.Froze()

// UnmarshalExact preserves map-style, case-sensitive keys when reading selected
// fields into a struct without allocating a map for every object.
func UnmarshalExact(data []byte, value any) error { return exactCodec.Unmarshal(data, value) }

func Marshal(value any) ([]byte, error) { return codec.Marshal(value) }

// plainString makes one owned copy without constructing decoder state.
func plainString(data []byte) (string, bool) {
	if len(data) < 2 || data[0] != '"' || data[len(data)-1] != '"' {
		return "", false
	}
	for _, c := range data[1 : len(data)-1] {
		if c < 0x20 || c >= 0x80 || c == '"' || c == '\\' {
			return "", false
		}
	}
	return string(data[1 : len(data)-1]), true
}

// String avoids a heap-allocated destination pointer for common scalar fields.
// Escaped and Unicode strings use Sonic with an additional syntax check for raw
// control bytes that Sonic currently accepts in some escaped strings.
func String(data []byte) (string, error) {
	if value, ok := plainString(data); ok {
		return value, nil
	}
	return decodeString(data)
}

func decodeString(data []byte) (string, error) {
	if !json.Valid(data) {
		return "", errors.New("invalid JSON string")
	}
	var value string
	err := codec.Unmarshal(data, &value)
	return value, err
}

func Unmarshal(data []byte, value any) error {
	if target, ok := value.(*string); ok && target != nil {
		if decoded, plain := plainString(data); plain {
			*target = decoded
			return nil
		}
		if !json.Valid(data) {
			return errors.New("invalid JSON string")
		}
	}
	return codec.Unmarshal(data, value)
}
func NewEncoder(w io.Writer) sonic.Encoder { return codec.NewEncoder(w) }
func NewDecoder(r io.Reader) sonic.Decoder { return codec.NewDecoder(r) }

// MarshalInto replaces a caller-owned scratch buffer with standard-compatible
// JSON. Callers must not reuse it while any result still refers to its bytes.
func MarshalInto(buffer *[]byte, value any) error {
	*buffer = (*buffer)[:0]
	if err := encoder.EncodeInto(buffer, value, encoder.SortMapKeys|encoder.CompactMarshaler|encoder.ValidateString); err != nil {
		return err
	}
	// Most addresses contain no HTML-sensitive characters. Avoid allocating a
	// second buffer for an escaping pass that would leave those bytes unchanged.
	if bytes.ContainsAny(*buffer, "<>&\u2028\u2029") {
		*buffer = encoder.HTMLEscape(nil, *buffer)
	}
	return nil
}
