package store

import (
	"testing"

	"trainee-backend/internal/models"
)

func TestFilterActiveAtletes(t *testing.T) {
	input := []models.Atleta{
		{ID: "a-1", Nom: "Actiu 1", Actiu: true},
		{ID: "a-2", Nom: "Inactiu", Actiu: false},
		{ID: "a-3", Nom: "Actiu 2", Actiu: true},
	}

	got := filterActiveAtletes(input)
	if len(got) != 2 {
		t.Fatalf("expected 2 active athletes, got %d", len(got))
	}
	if got[0].ID != "a-1" || got[1].ID != "a-3" {
		t.Fatalf("unexpected athlete IDs: %+v", got)
	}

	empty := filterActiveAtletes([]models.Atleta{{ID: "a-x", Actiu: false}})
	if len(empty) != 0 {
		t.Fatalf("expected 0 active athletes, got %d", len(empty))
	}
}
