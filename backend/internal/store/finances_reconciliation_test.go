package store

import "testing"

func TestBankReconciliationFuzzyMatching(t *testing.T) {
	obsSEPA := normalizeBankText("Javier Ortu o P rez Zegama")
	sc := scoreNameInObservacions(obsSEPA, "Javier Ortuño Pérez")
	if sc < 88 {
		t.Fatalf("expected high SEPA match score >= 88 for 'Javier Ortu o P rez', got %d", sc)
	}

	obsCamp := normalizeBankText("TC ZEGAMA Alfonso Canals")
	scCamp := scoreNameInObservacions(obsCamp, "Alfonso Canals")
	if scCamp < 95 {
		t.Fatalf("expected exact name match >= 95 for 'Alfonso Canals', got %d", scCamp)
	}

	kwPts, hits := scoreConceptKeywords(obsCamp, "Reserva Training Camp Zegama", "TC Zegama")
	if kwPts < 20 || len(hits) == 0 {
		t.Fatalf("expected keyword match for Zegama, got pts=%d hits=%v", kwPts, hits)
	}

	kwOther, _ := scoreConceptKeywords(obsCamp, "Reserva Training Camp Chamonix", "TC Chamonix")
	if kwOther >= kwPts {
		t.Fatalf("expected Zegama (%d) to outscore Chamonix (%d) on 'TC ZEGAMA Alfonso Canals'", kwPts, kwOther)
	}

	amt, err := parseBBVAAmount("-3711.96")
	if err != nil || amt != -3711.96 {
		t.Fatalf("unexpected BBVA amount: %v (err=%v)", amt, err)
	}
	amtComma, err := parseBBVAAmount("-3.711,96")
	if err != nil || amtComma != -3711.96 {
		t.Fatalf("unexpected comma amount: %v (err=%v)", amtComma, err)
	}
	dt, err := parseBBVADate("27/11/2026")
	if err != nil || dt != "2026-11-27" {
		t.Fatalf("unexpected BBVA date: %s (err=%v)", dt, err)
	}
}
