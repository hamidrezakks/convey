package jsoncodec

import (
	"bytes"
	stdjson "encoding/json"
	"reflect"
	"testing"
)

func TestCompatibleEncoding(t *testing.T) {
	value := map[string]any{"z": "<script>&\u2028", "a": stdjson.RawMessage(`{"large":9007199254740993,"nested":[true,null]}`)}
	want, err := stdjson.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	for range 20 {
		got, err := Marshal(value)
		if err != nil || !bytes.Equal(got, want) {
			t.Fatalf("got %s (%v), want %s", got, err, want)
		}
	}
	var got map[string]RawMessage
	if err := Unmarshal(want, &got); err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(got["a"], []byte("9007199254740993")) {
		t.Fatal("large integer changed")
	}
	if _, err := Marshal(map[string]RawMessage{"invalid": []byte(`{"broken":`)}); err == nil {
		t.Fatal("invalid raw JSON accepted")
	}
}

func TestDecodedValuesOwnTheirStorage(t *testing.T) {
	input := []byte(`{"name":"alice@example.test","raw":{"key":"value"}}`)
	var got struct {
		Name string
		Raw  RawMessage
	}
	if err := Unmarshal(input, &got); err != nil {
		t.Fatal(err)
	}
	clear(input) // Gateway upstream buffers are cleared and returned to a pool.
	if got.Name != "alice@example.test" || string(got.Raw) != `{"key":"value"}` {
		t.Fatalf("decoded data aliases request storage: %+v", got)
	}
}

func TestRejectMalformedJSON(t *testing.T) {
	for _, input := range []string{`{"a":1} {"b":2}`, `{"a":1}garbage`, `{"a":01}`, `{"a":[1,]}`, `{"a":"\x"}`, `{"a":NaN}`} {
		var got map[string]RawMessage
		if err := Unmarshal([]byte(input), &got); err == nil {
			t.Errorf("accepted malformed JSON %q", input)
		}
	}
}

func TestStreamingCompatibility(t *testing.T) {
	var buf bytes.Buffer
	if err := NewEncoder(&buf).Encode(map[string]string{"text": "<&>"}); err != nil {
		t.Fatal(err)
	}
	if got := buf.String(); got != "{\"text\":\"\\u003c\\u0026\\u003e\"}\n" {
		t.Fatal(got)
	}
	var got map[string]string
	if err := NewDecoder(&buf).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, map[string]string{"text": "<&>"}) {
		t.Fatal(got)
	}
}

func BenchmarkMessageJSON(b *testing.B) {
	body := []byte(`{"userId":"alice","idempotencyKey":"order-1","team":"orders","recipients":{"email":"alice@example.test","phone":"+12025550101"},"channels":[{"channel":"email","content":{"subject":"Order confirmed","text":"Thank you"}}],"metadata":{"large":9007199254740993}}`)
	for _, tc := range []struct {
		name      string
		marshal   func(any) ([]byte, error)
		unmarshal func([]byte, any) error
	}{
		{"stdlib", stdjson.Marshal, stdjson.Unmarshal}, {"sonic", Marshal, Unmarshal},
	} {
		b.Run(tc.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				var m map[string]RawMessage
				if err := tc.unmarshal(body, &m); err != nil {
					b.Fatal(err)
				}
				if _, err := tc.marshal(m); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func BenchmarkBulkMessageJSON(b *testing.B) {
	message := []byte(`{"userId":"alice","idempotencyKey":"order-1","team":"orders","recipients":{"email":"alice@example.test","phone":"+12025550101"},"channels":[{"channel":"email","content":{"subject":"Order confirmed","text":"Thank you"}}],"metadata":{"large":9007199254740993}}`)
	messages := make([][]byte, 100)
	for i := range messages {
		messages[i] = message
	}
	body := append([]byte{'['}, bytes.Join(messages, []byte{','})...)
	body = append(body, ']')
	for _, tc := range []struct {
		name      string
		marshal   func(any) ([]byte, error)
		unmarshal func([]byte, any) error
	}{
		{"stdlib", stdjson.Marshal, stdjson.Unmarshal}, {"sonic", Marshal, Unmarshal},
	} {
		b.Run(tc.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				var m []map[string]RawMessage
				if err := tc.unmarshal(body, &m); err != nil {
					b.Fatal(err)
				}
				if _, err := tc.marshal(m); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func TestPlainStringDecodeAllocations(t *testing.T) {
	input := []byte(`"alice@example.test"`)
	var value string
	n := testing.AllocsPerRun(100, func() {
		if err := Unmarshal(input, &value); err != nil {
			t.Fatal(err)
		}
	})
	if n > 1 {
		t.Fatalf("plain string decode allocated %g times; want at most one owned copy", n)
	}
	clear(input)
	if value != "alice@example.test" {
		t.Fatal("string aliases caller buffer")
	}
}

func TestStringDecodeCompatibility(t *testing.T) {
	for _, input := range []string{`""`, `"alice"`, ` "alice" `, `"a\/b"`, `"a\nb"`, `"\u2028"`, `"café"`, `null`, `123`, `"\x41"`, `"a"tail`, "\"line\nfeed\"", string([]byte{'"', 0xff, '"'}), `"unterminated`, `"a"b"`} {
		want, got := "initial", "initial"
		wantErr := stdjson.Unmarshal([]byte(input), &want)
		gotErr := Unmarshal([]byte(input), &got)
		if (wantErr == nil) != (gotErr == nil) || (wantErr == nil && want != got) {
			t.Fatalf("input %q: got %q (%v), want %q (%v)", input, got, gotErr, want, wantErr)
		}
	}
}

func FuzzStringDecodeCompatibility(f *testing.F) {
	for _, s := range []string{`"alice"`, `"a\"b"`, `"a\\b"`, `"\u2028"`, `"café"`, `null`, `""`, `"a"tail`, "\"a\nb\""} {
		f.Add([]byte(s))
	}
	f.Fuzz(func(t *testing.T, input []byte) {
		want, got := "unchanged", "unchanged"
		wantErr := stdjson.Unmarshal(input, &want)
		gotErr := Unmarshal(input, &got)
		var scalarWant string
		scalarErr := stdjson.Unmarshal(input, &scalarWant)
		scalarGot, err := String(input)
		if (err == nil) != (scalarErr == nil) || (err == nil && scalarGot != scalarWant) {
			t.Fatalf("String(%q) = %q (%v), want %q (%v)", input, scalarGot, err, scalarWant, scalarErr)
		}
		if (wantErr == nil) != (gotErr == nil) || (wantErr == nil && want != got) {
			t.Fatalf("input %q: got %q (%v), want %q (%v)", input, got, gotErr, want, wantErr)
		}
	})
}

func TestMarshalIntoCompatibility(t *testing.T) {
	value := map[string]any{"html": "<>&\u2028", "raw": RawMessage(`{"number":9007199254740993}`)}
	want, err := Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	buffer := make([]byte, 0, 512)
	if err := MarshalInto(&buffer, value); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(buffer, want) {
		t.Fatalf("got %s, want %s", buffer, want)
	}
	if err := MarshalInto(&buffer, map[string]RawMessage{"bad": RawMessage(`broken`)}); err == nil {
		t.Fatal("invalid raw value accepted")
	}
}

func FuzzMarshalIntoCompatibility(f *testing.F) {
	for _, v := range []string{"alice@example.test", "<>&", "\u2028\u2029", "\\u2028", string([]byte{0xff})} {
		f.Add([]byte(v))
	}
	f.Fuzz(func(t *testing.T, input []byte) {
		value := map[string]any{"text": string(input), "raw": RawMessage(`{"number":9007199254740993}`)}
		want, err := Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		buffer := make([]byte, 0, len(want)+32)
		if err := MarshalInto(&buffer, value); err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(buffer, want) {
			t.Fatalf("got %q, want %q", buffer, want)
		}
	})
}
