package store

import (
	"encoding/json"
	"testing"
)

func TestMarshalLogDetails(t *testing.T) {
	if got := marshalLogDetails(nil); got != nil {
		t.Fatalf("expected nil for nil input, got %q", *got)
	}

	empty := "   "
	if got := marshalLogDetails(&empty); got != nil {
		t.Fatalf("expected nil for whitespace input, got %q", *got)
	}

	validJSON := `{"validat_per_nom":"Laia","count":3}`
	if got := marshalLogDetails(&validJSON); got == nil || *got != validJSON {
		t.Fatalf("expected valid JSON preserved, got %v", got)
	}

	plainErr := `pq: syntax error at "foo"`
	got := marshalLogDetails(&plainErr)
	if got == nil {
		t.Fatal("expected JSON-wrapped error string, got nil")
	}
	if !json.Valid([]byte(*got)) {
		t.Fatalf("output is not valid JSON: %q", *got)
	}
	var parsed map[string]string
	if err := json.Unmarshal([]byte(*got), &parsed); err != nil {
		t.Fatalf("failed to unmarshal wrapped error: %v", err)
	}
	if parsed["detail"] != plainErr {
		t.Fatalf("got detail %q, want %q", parsed["detail"], plainErr)
	}
}
