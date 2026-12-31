package store

import (
	"testing"

	"trainee-backend/internal/models"
)

func TestBuildRolledOverSeriesFields(t *testing.T) {
	cases := []struct {
		name     string
		prev     models.FinSerie
		target   int
		wantCodi string
		wantPref string
		wantDesc string
	}{
		{
			name:     "ordinaria_4digit",
			prev:     models.FinSerie{Codi: "F2026", Prefix: "F2026-", Descripcio: "Sèrie Ordinària General 2026", Tipus: "ordinaria", AnyFiscal: 2026},
			target:   2027,
			wantCodi: "F2027",
			wantPref: "F2027-",
			wantDesc: "Sèrie Ordinària General 2027",
		},
		{
			name:     "rectificativa_4digit",
			prev:     models.FinSerie{Codi: "R2026", Prefix: "R2026-", Descripcio: "Sèrie Rectificativa / Abonaments 2026", Tipus: "rectificativa", AnyFiscal: 2026},
			target:   2027,
			wantCodi: "R2027",
			wantPref: "R2027-",
			wantDesc: "Sèrie Rectificativa / Abonaments 2027",
		},
		{
			name:     "une_specific_4digit",
			prev:     models.FinSerie{Codi: "GIT2026", Prefix: "GIT2026-", Descripcio: "Gitraining 2026", Tipus: "ordinaria", AnyFiscal: 2026},
			target:   2027,
			wantCodi: "GIT2027",
			wantPref: "GIT2027-",
			wantDesc: "Gitraining 2027",
		},
		{
			name:     "two_digit_suffix",
			prev:     models.FinSerie{Codi: "F26", Prefix: "F26-", Descripcio: "Ordinària", Tipus: "ordinaria", AnyFiscal: 2026},
			target:   2027,
			wantCodi: "F27",
			wantPref: "F27-",
			wantDesc: "Ordinària (2027)",
		},
		{
			name:     "no_year_code",
			prev:     models.FinSerie{Codi: "GEN", Prefix: "GEN/", Descripcio: "General", Tipus: "ordinaria", AnyFiscal: 2026},
			target:   2027,
			wantCodi: "GEN-2027",
			wantPref: "GEN2027/",
			wantDesc: "General (2027)",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			codi, pref, desc := BuildRolledOverSeriesFields(tc.prev, tc.target)
			if codi != tc.wantCodi || pref != tc.wantPref || desc != tc.wantDesc {
				t.Fatalf("got (%q, %q, %q), want (%q, %q, %q)", codi, pref, desc, tc.wantCodi, tc.wantPref, tc.wantDesc)
			}
		})
	}
}
