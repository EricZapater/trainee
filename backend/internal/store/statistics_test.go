package store

import (
	"math"
	"reflect"
	"testing"
	"time"
)

func TestComputeActiveDuration(t *testing.T) {
	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	now := base.Add(100 * 24 * time.Hour)

	// Always active, no history
	d1 := computeActiveDuration(base, true, nil, now)
	if math.Abs(d1.Hours()/24-100) > 0.001 {
		t.Fatalf("expected 100 days, got %.2f", d1.Hours()/24)
	}

	// Inactive with no history
	d2 := computeActiveDuration(base, false, nil, now)
	if d2 != 0 {
		t.Fatalf("expected 0 days, got %.2f", d2.Hours()/24)
	}

	// Active days 0..30, inactive 30..60, active 60..100 => 70 active days
	events := []statusEvent{
		{Accio: "deactivate", CreatedAt: base.Add(30 * 24 * time.Hour)},
		{Accio: "activate", CreatedAt: base.Add(60 * 24 * time.Hour)},
	}
	d3 := computeActiveDuration(base, true, events, now)
	if math.Abs(d3.Hours()/24-70) > 0.001 {
		t.Fatalf("expected 70 active days, got %.2f", d3.Hours()/24)
	}

	// Active days 0..20, then deactivated permanently => 20 active days
	events2 := []statusEvent{
		{Accio: "deactivate", CreatedAt: base.Add(20 * 24 * time.Hour)},
	}
	d4 := computeActiveDuration(base, false, events2, now)
	if math.Abs(d4.Hours()/24-20) > 0.001 {
		t.Fatalf("expected 20 active days, got %.2f", d4.Hours()/24)
	}
}

func TestWasActiveDuringMonth(t *testing.T) {
	created := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
	events := []statusEvent{
		{Accio: "deactivate", CreatedAt: time.Date(2026, 2, 15, 0, 0, 0, 0, time.UTC)},
		{Accio: "activate", CreatedAt: time.Date(2026, 4, 10, 0, 0, 0, 0, time.UTC)},
	}

	cases := []struct {
		month int
		want  bool
	}{
		{1, true},  // joined Jan 10
		{2, true},  // active until Feb 15
		{3, false}, // inactive all March
		{4, true},  // reactivated Apr 10
		{5, true},  // active all May
	}
	for _, tc := range cases {
		mStart := time.Date(2026, time.Month(tc.month), 1, 0, 0, 0, 0, time.UTC)
		mEnd := mStart.AddDate(0, 1, 0).Add(-time.Nanosecond)
		got := wasActiveDuringMonth(created, true, events, mStart, mEnd)
		if got != tc.want {
			t.Fatalf("month %d: got %v, want %v", tc.month, got, tc.want)
		}
	}
}

func TestParseAcquisitionAnswers(t *testing.T) {
	ch, det := parseAcquisitionAnswers("Instagram, Altres: Recomanació d'un amic, YouTube")
	wantCh := []string{"Instagram", "Altres", "YouTube"}
	wantDet := []string{"Recomanació d'un amic"}
	if !reflect.DeepEqual(ch, wantCh) {
		t.Fatalf("channels = %v, want %v", ch, wantCh)
	}
	if !reflect.DeepEqual(det, wantDet) {
		t.Fatalf("details = %v, want %v", det, wantDet)
	}

	ch2, det2 := parseAcquisitionAnswers("Altres: Strava club")
	if !reflect.DeepEqual(ch2, []string{"Altres"}) || !reflect.DeepEqual(det2, []string{"Strava club"}) {
		t.Fatalf("single altres mismatch: ch=%v det=%v", ch2, det2)
	}
}
