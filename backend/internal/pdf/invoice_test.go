package pdf

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"trainee-backend/internal/models"
)

func TestGenerateInvoiceHTMLUsesFrozenSnapshotsAndEmesaAt(t *testing.T) {
	num := "R2026-0001"
	emesaAt := time.Date(2026, 3, 15, 10, 30, 0, 0, time.UTC)

	f := &models.FinFacturaVenda{
		NumeroComplet:   &num,
		TipusFactura:    "R1",
		EstatDocument:   "emesa",
		ClientNom:       "Nom Nou Mutable",
		ClientNif:       "99999999Z",
		Concepte:        "Quota <script>alert(1)</script>",
		BaseImposable:   -100.00,
		IvaPercentatge:  10.5,
		IvaImport:       -10.50,
		IrpfPercentatge: 15,
		IrpfImport:      -15.00,
		TotalFactura:    -95.50,
		DataEmissio:     "2026-03-15",
		DataVenciment:   "2026-03-15",
		PeriodeInici:    "2026-03-01",
		PeriodeFi:       "2026-03-31",
		EmesaAt:         &emesaAt,
		EmissorSnapshot: json.RawMessage(`{"rao_social":"Frozen Emissor SL","nom_comercial":"FrozenBrand","nif_cif":"B12345678","iban_principal":"ES1234567890"}`),
		ClientSnapshot:  json.RawMessage(`{"nom_fiscal":"Client Congelat SA","nif_cif":"A87654321","adreca":"C/ Major 1","cp":"08001","poblacio":"Barcelona","provincia":"Barcelona"}`),
	}

	liveCfg := &models.FinConfiguracioEmpresa{
		RaoSocial:    "Empresa Canviada SL",
		NomComercial: "NewBrand",
		NifCif:       "B00000000",
	}

	outBytes, err := GenerateInvoiceHTML(f, liveCfg)
	if err != nil {
		t.Fatalf("GenerateInvoiceHTML failed: %v", err)
	}
	out := string(outBytes)

	if !strings.Contains(out, "Frozen Emissor SL") || !strings.Contains(out, "FrozenBrand") {
		t.Fatalf("expected frozen emissor snapshot in HTML")
	}
	if strings.Contains(out, "Empresa Canviada SL") || strings.Contains(out, "NewBrand") {
		t.Fatalf("emitted invoice should not render mutable live config")
	}
	if !strings.Contains(out, "Client Congelat SA") || !strings.Contains(out, "C/ Major 1") {
		t.Fatalf("expected frozen client snapshot and address in HTML")
	}
	if !strings.Contains(out, "10.5%") {
		t.Fatalf("expected fractional tax rate 10.5%% in HTML")
	}
	if strings.Contains(out, "--15.00") {
		t.Fatalf("IRPF negative sign formatted incorrectly with '--'")
	}
	if !strings.Contains(out, "15/03/2026 11:30") {
		t.Fatalf("expected EmesaAt rendered in Europe/Madrid timezone")
	}
	if strings.Contains(out, "<script>alert(1)</script>") {
		t.Fatalf("concept must be HTML-escaped")
	}
}
