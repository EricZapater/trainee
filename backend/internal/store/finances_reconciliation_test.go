package store

import (
	"testing"

	"trainee-backend/internal/models"
)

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

func TestFindMatchingInvoiceSubset(t *testing.T) {
	invs := []models.FinFacturaVenda{
		{ID: "camp-1", ClientID: "c1", ClientNom: "Joan Garcia", ImportPendent: 250.00, DataEmissio: "2026-10-01"},
		{ID: "forca-1", ClientID: "c1", ClientNom: "Joan Garcia", ImportPendent: 45.00, DataEmissio: "2026-11-01"},
		{ID: "trail-1", ClientID: "c1", ClientNom: "Joan Garcia", ImportPendent: 75.00, DataEmissio: "2026-11-02"},
	}

	// Non-adjacent 2-of-3 match (forca + trail skipping camp)
	sub := findMatchingInvoiceSubset(invs, 120.00, 16)
	if len(sub) != 2 || sub[0].ID != "forca-1" || sub[1].ID != "trail-1" {
		t.Fatalf("expected [forca-1, trail-1], got %+v", sub)
	}

	// Cross-athlete family match (husband + wife)
	family := []models.FinFacturaVenda{
		{ID: "h1", ClientID: "c1", ClientNom: "Joan Garcia", ImportPendent: 70.00, DataEmissio: "2026-11-01"},
		{ID: "other", ClientID: "c3", ClientNom: "Altres", ImportPendent: 99.00, DataEmissio: "2026-11-01"},
		{ID: "w1", ClientID: "c2", ClientNom: "Maria Lopez", ImportPendent: 65.50, DataEmissio: "2026-11-02"},
	}
	subFam := findMatchingInvoiceSubset(family, 135.50, 16)
	if len(subFam) != 2 || subFam[0].ID != "h1" || subFam[1].ID != "w1" {
		t.Fatalf("expected [h1, w1], got %+v", subFam)
	}

	// 3-invoice match within cent tolerance (±0.02€)
	three := []models.FinFacturaVenda{
		{ID: "a", ImportPendent: 33.33},
		{ID: "b", ImportPendent: 33.33},
		{ID: "c", ImportPendent: 33.33},
	}
	sub3 := findMatchingInvoiceSubset(three, 100.00, 16)
	if len(sub3) != 3 {
		t.Fatalf("expected 3 invoices matching 100.00 within ±0.03€, got %d", len(sub3))
	}

	// No match
	if noMatch := findMatchingInvoiceSubset(invs, 999.00, 16); noMatch != nil {
		t.Fatalf("expected nil for unreachable amount, got %+v", noMatch)
	}
}

