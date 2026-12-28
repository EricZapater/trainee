package store

import (
	"testing"
	"time"
)

func TestMonthRangeBounds(t *testing.T) {
	tests := []struct {
		name      string
		input     string
		wantStart string
		wantEnd   string
		wantErr   bool
	}{
		{name: "normal month", input: "2026-04", wantStart: "2026-04-01", wantEnd: "2026-05-01"},
		{name: "december rollover", input: "2026-12", wantStart: "2026-12-01", wantEnd: "2027-01-01"},
		{name: "leap february", input: "2024-02", wantStart: "2024-02-01", wantEnd: "2024-03-01"},
		{name: "trimmed whitespace", input: " 2026-09 ", wantStart: "2026-09-01", wantEnd: "2026-10-01"},
		{name: "invalid empty", input: "", wantErr: true},
		{name: "invalid month 13", input: "2026-13", wantErr: true},
		{name: "invalid format", input: "2026/04", wantErr: true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			start, end, err := monthRangeBounds(tc.input)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error for %q, got nil", tc.input)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error for %q: %v", tc.input, err)
			}
			if start != tc.wantStart || end != tc.wantEnd {
				t.Fatalf("for %q got [%s, %s), want [%s, %s)", tc.input, start, end, tc.wantStart, tc.wantEnd)
			}
		})
	}
}

func TestBuildCashflowColumnsNoDay31Rollover(t *testing.T) {
	now := time.Date(2026, 3, 31, 15, 30, 0, 0, time.UTC)
	cols, pastStart, currentStart, futureEnd := buildCashflowColumns(now, 3, 3)

	if pastStart != "2025-12-01" {
		t.Fatalf("pastStart = %s, want 2025-12-01", pastStart)
	}
	if currentStart != "2026-03-01" {
		t.Fatalf("currentStart = %s, want 2026-03-01", currentStart)
	}
	if futureEnd != "2026-07-01" {
		t.Fatalf("futureEnd = %s, want 2026-07-01", futureEnd)
	}

	wantKeys := []string{"2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"}
	wantTypes := []string{"past", "past", "past", "current", "future", "future", "future"}
	if len(cols) != len(wantKeys) {
		t.Fatalf("len(cols) = %d, want %d", len(cols), len(wantKeys))
	}
	for i := range wantKeys {
		if cols[i].MonthKey != wantKeys[i] || cols[i].Tipus != wantTypes[i] {
			t.Fatalf("cols[%d] = {%s, %s}, want {%s, %s}", i, cols[i].MonthKey, cols[i].Tipus, wantKeys[i], wantTypes[i])
		}
	}
}

func TestPopulateCashflowColumnsRunningBalance(t *testing.T) {
	now := time.Date(2026, 3, 31, 10, 0, 0, 0, time.UTC)
	cols, _, _, _ := buildCashflowColumns(now, 1, 1)

	pastVendes := map[string]float64{"2026-02": 1000.55}
	pastCompres := map[string]float64{"2026-02": 200.10}
	pastDespeses := map[string]float64{"2026-02": 50.25}
	futureFites := map[string]float64{"2026-03": 300.00, "2026-04": 150.40}
	futureCompres := map[string]float64{"2026-03": 100.00}

	populateCashflowColumns(cols, 500.00, 800.00, 120.00, pastVendes, pastCompres, pastDespeses, futureFites, futureCompres)

	// 2026-02 (past): 500 + (1000.55 - 200.10 - 50.25) = 1250.20
	if cols[0].SaldoInicial != 500.00 || cols[0].Net != 750.20 || cols[0].SaldoFinal != 1250.20 {
		t.Fatalf("past col unexpected: %+v", cols[0])
	}
	// 2026-03 (current): 1250.20 + (800 + 300 - 100 - 120) = 2130.20
	if cols[1].SaldoInicial != 1250.20 || cols[1].Net != 880.00 || cols[1].SaldoFinal != 2130.20 {
		t.Fatalf("current col unexpected: %+v", cols[1])
	}
	// 2026-04 (future): 2130.20 + (800 + 150.40 - 0 - 120) = 2960.60
	if cols[2].SaldoInicial != 2130.20 || cols[2].Net != 830.40 || cols[2].SaldoFinal != 2960.60 {
		t.Fatalf("future col unexpected: %+v", cols[2])
	}
}
