package store

import (
	"strings"
	"testing"
)

func intPtr(v int) *int {
	return &v
}

func TestCalculateHooperScore(t *testing.T) {
	if got := calculateHooperScore(1, 5, 1, 5); got != 4 {
		t.Fatalf("expected best score 4, got %d", got)
	}
	if got := calculateHooperScore(5, 1, 5, 1); got != 20 {
		t.Fatalf("expected worst score 20, got %d", got)
	}
	if got := calculateHooperScore(2, 4, 2, 4); got != 8 {
		t.Fatalf("expected score 8, got %d", got)
	}
}

func TestBuildWellnessDataHandlesNullFields(t *testing.T) {
	if got := buildWellnessData(nil, intPtr(4), nil, intPtr(2), intPtr(4), intPtr(6), []byte("[]"), "note"); got != nil {
		t.Fatalf("expected nil when fatiga is nil, got %+v", got)
	}

	got := buildWellnessData(intPtr(2), intPtr(4), nil, intPtr(3), intPtr(5), intPtr(7), nil, "ok")
	if got == nil {
		t.Fatal("expected non-nil wellness data")
	}
	if got.Fatiga != 2 || got.SonQualitat != 4 || got.DolorMuscular != 0 || got.Estres != 3 || got.Humor != 5 || got.RPESetmanal != 7 {
		t.Fatalf("unexpected wellness values: %+v", got)
	}
	if got.ZonesDolor == nil || len(got.ZonesDolor) != 0 {
		t.Fatalf("expected empty non-nil ZonesDolor slice, got %#v", got.ZonesDolor)
	}
	if got.Notes != "ok" {
		t.Fatalf("expected notes 'ok', got %q", got.Notes)
	}

	withNullJSON := buildWellnessData(intPtr(2), intPtr(4), nil, intPtr(2), intPtr(4), intPtr(6), []byte("null"), "")
	if withNullJSON == nil || withNullJSON.ZonesDolor == nil || len(withNullJSON.ZonesDolor) != 0 {
		t.Fatalf("expected empty non-nil ZonesDolor slice for JSON null, got %#v", withNullJSON)
	}
}

func TestSubmitWellnessQueryUsesNullForDeprecatedDolorMuscular(t *testing.T) {
	if !strings.Contains(submitWellnessQuery, "$3, $4, NULL, $5, $6, $7, $8, $9, $10") {
		t.Fatalf("expected INSERT VALUES to store NULL for wellness_dolor_muscular, got:\n%s", submitWellnessQuery)
	}
	if !strings.Contains(submitWellnessQuery, "wellness_dolor_muscular = NULL") {
		t.Fatalf("expected DO UPDATE to set wellness_dolor_muscular = NULL, got:\n%s", submitWellnessQuery)
	}
	if strings.Contains(submitWellnessQuery, "wellness_dolor_muscular = 0") {
		t.Fatalf("query must not set wellness_dolor_muscular = 0 (violates CHECK BETWEEN 1 AND 5)")
	}
}
