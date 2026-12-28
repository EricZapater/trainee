package store

import (
	"reflect"
	"testing"

	"trainee-backend/internal/models"
)

func TestFilterAndIsChecklistComplete(t *testing.T) {
	items := []models.AcademiaChecklistItem{
		{ID: "chk-1", Text: "Primer punt"},
		{ID: "chk-2", Text: "Segon punt"},
		{ID: "chk-3", Text: "Tercer punt"},
	}

	if !isChecklistComplete(nil, nil) {
		t.Fatalf("expected empty checklist to be complete")
	}
	if !isChecklistComplete([]models.AcademiaChecklistItem{}, []string{}) {
		t.Fatalf("expected 0-item checklist to be complete")
	}

	if isChecklistComplete(items, nil) {
		t.Fatalf("expected 0/3 to be incomplete")
	}
	if isChecklistComplete(items, []string{"chk-1", "chk-2"}) {
		t.Fatalf("expected 2/3 to be incomplete")
	}
	if isChecklistComplete(items, []string{"chk-1", "chk-1", "chk-1"}) {
		t.Fatalf("expected duplicate IDs not to satisfy checklist completeness")
	}
	if isChecklistComplete(items, []string{"chk-1", "chk-2", "unknown-id"}) {
		t.Fatalf("expected unknown IDs not to satisfy checklist completeness")
	}

	filtered := filterChecklistCompleted([]string{" chk-1 ", "chk-2", "chk-1", "unknown", "chk-3"}, items)
	want := []string{"chk-1", "chk-2", "chk-3"}
	if !reflect.DeepEqual(filtered, want) {
		t.Fatalf("filterChecklistCompleted() = %v, want %v", filtered, want)
	}
	if !isChecklistComplete(items, []string{"chk-3", "chk-1", "chk-2"}) {
		t.Fatalf("expected all 3 valid IDs in any order to be complete")
	}
}
