package pdf

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html"
	"strconv"
	"time"

	"trainee-backend/internal/models"
)

type emissorSnapshot struct {
	RaoSocial     string `json:"rao_social"`
	NomComercial  string `json:"nom_comercial"`
	NifCif        string `json:"nif_cif"`
	Adreca        string `json:"adreca"`
	CP            string `json:"cp"`
	Poblacio      string `json:"poblacio"`
	Provincia     string `json:"provincia"`
	Email         string `json:"email"`
	IbanPrincipal string `json:"iban_principal"`
	PeuLegal      string `json:"peu_legal"`
}

type clientSnapshot struct {
	NomFiscal string `json:"nom_fiscal"`
	NifCif    string `json:"nif_cif"`
	Adreca    string `json:"adreca"`
	CP        string `json:"cp"`
	Poblacio  string `json:"poblacio"`
	Provincia string `json:"provincia"`
	Email     string `json:"email"`
}

func formatPct(v float64) string {
	return strconv.FormatFloat(v, 'f', -1, 64) + "%"
}

// GenerateInvoiceHTML genera una plantilla HTML neta, responsive i elegant per a la factura de venda
// amb els snapshots fiscals congelats d'emissor i client, el desglossament de Base, IVA i Retenció (IRPF),
// l'IBAN de pagament de l'empresa destacat i el bloc reservat per a Veri*factu (Fase 2).
func GenerateInvoiceHTML(f *models.FinFacturaVenda, cfg *models.FinConfiguracioEmpresa) ([]byte, error) {
	if cfg == nil {
		cfg = &models.FinConfiguracioEmpresa{}
	}
	numFactura := "ESBORRANY"
	if f.NumeroComplet != nil && *f.NumeroComplet != "" {
		numFactura = *f.NumeroComplet
	}

	titolDoc := "FACTURA"
	if f.TipusFactura == "R1" {
		titolDoc = "FACTURA RECTIFICATIVA"
	}
	if f.EstatDocument == "esborrany" {
		titolDoc += " (ESBORRANY)"
	}

	// Recuperar dades emissor (prioritzar snapshot congelat si és emesa)
	emissorNom := cfg.RaoSocial
	emissorNomComercial := cfg.NomComercial
	emissorCIF := cfg.NifCif
	emissorAdreca := cfg.Adreca
	emissorCP := cfg.CP
	emissorPoblacio := cfg.Poblacio
	emissorProvincia := cfg.Provincia
	emissorEmail := cfg.EmailAdministracio
	emissorIban := cfg.IbanPrincipal
	emissorPeu := cfg.PeuLegal

	if f.EstatDocument == "emesa" && len(f.EmissorSnapshot) > 0 {
		var es emissorSnapshot
		if err := json.Unmarshal(f.EmissorSnapshot, &es); err == nil {
			if es.RaoSocial != "" {
				emissorNom = es.RaoSocial
			}
			if es.NomComercial != "" {
				emissorNomComercial = es.NomComercial
			}
			if es.NifCif != "" {
				emissorCIF = es.NifCif
			}
			if es.Adreca != "" {
				emissorAdreca = es.Adreca
			}
			if es.CP != "" {
				emissorCP = es.CP
			}
			if es.Poblacio != "" {
				emissorPoblacio = es.Poblacio
			}
			if es.Provincia != "" {
				emissorProvincia = es.Provincia
			}
			if es.Email != "" {
				emissorEmail = es.Email
			}
			if es.IbanPrincipal != "" {
				emissorIban = es.IbanPrincipal
			}
			if es.PeuLegal != "" {
				emissorPeu = es.PeuLegal
			}
		}
	}

	// Dades client (prioritzar snapshot congelat si és emesa)
	clientNom := f.ClientNom
	clientNif := f.ClientNif
	clientAdreca := ""
	clientCP := ""
	clientPoblacio := ""
	clientProvincia := ""
	if f.EstatDocument == "emesa" && len(f.ClientSnapshot) > 0 {
		var cs clientSnapshot
		if err := json.Unmarshal(f.ClientSnapshot, &cs); err == nil {
			if cs.NomFiscal != "" {
				clientNom = cs.NomFiscal
			}
			if cs.NifCif != "" {
				clientNif = cs.NifCif
			}
			clientAdreca = cs.Adreca
			clientCP = cs.CP
			clientPoblacio = cs.Poblacio
			clientProvincia = cs.Provincia
		}
	}

	var buf bytes.Buffer
	buf.WriteString(`<!DOCTYPE html>
<html lang="ca">
<head>
<meta charset="UTF-8">
<title>` + html.EscapeString(numFactura) + `</title>
<style>
  @page { size: A4; margin: 15mm; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    background: #ffffff;
    margin: 0;
    padding: 24px;
    font-size: 13px;
    line-height: 1.5;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 16px;
    margin-bottom: 24px;
  }
  .brand-title {
    font-size: 24px;
    font-weight: 800;
    color: #0284c7;
    letter-spacing: -0.5px;
    margin: 0 0 4px 0;
  }
  .doc-badge {
    text-align: right;
  }
  .doc-badge h1 {
    font-size: 18px;
    font-weight: 800;
    color: #0f172a;
    margin: 0 0 4px 0;
    text-transform: uppercase;
  }
  .doc-num {
    font-size: 16px;
    font-weight: 700;
    color: #0284c7;
  }
  .grid-parties {
    display: flex;
    justify-content: space-between;
    margin-bottom: 28px;
    gap: 20px;
  }
  .card-party {
    flex: 1;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 14px 16px;
  }
  .card-party h3 {
    margin: 0 0 8px 0;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #64748b;
  }
  .meta-grid {
    display: flex;
    gap: 16px;
    margin-bottom: 24px;
    background: #f1f5f9;
    padding: 12px 16px;
    border-radius: 8px;
  }
  .meta-item {
    flex: 1;
  }
  .meta-label {
    font-size: 10px;
    text-transform: uppercase;
    color: #64748b;
    font-weight: 700;
  }
  .meta-val {
    font-size: 13px;
    font-weight: 600;
    color: #0f172a;
  }
  table.items {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 24px;
  }
  table.items th {
    background: #0f172a;
    color: #ffffff;
    text-align: left;
    padding: 10px 12px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  table.items td {
    padding: 12px;
    border-bottom: 1px solid #e2e8f0;
  }
  .text-right { text-align: right; }
  .totals-container {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 28px;
  }
  .totals-box {
    width: 280px;
  }
  .totals-row {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    font-size: 13px;
    color: #334155;
  }
  .totals-row.total-final {
    border-top: 2px solid #0f172a;
    margin-top: 6px;
    padding-top: 10px;
    font-size: 16px;
    font-weight: 800;
    color: #0f172a;
  }
  .payment-box {
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    padding: 14px 16px;
    margin-bottom: 24px;
  }
  .payment-title {
    font-weight: 700;
    color: #166534;
    margin-bottom: 4px;
    font-size: 12px;
    text-transform: uppercase;
  }
  .payment-iban {
    font-family: monospace;
    font-size: 15px;
    font-weight: 700;
    color: #14532d;
    letter-spacing: 1px;
  }
  .footer {
    border-top: 1px solid #e2e8f0;
    padding-top: 12px;
    font-size: 10px;
    color: #94a3b8;
    text-align: center;
  }
  .rect-notice {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
    padding: 10px 14px;
    border-radius: 8px;
    margin-bottom: 20px;
    font-size: 12px;
    font-weight: 600;
  }
</style>
</head>
<body>

<div class="header">
  <div>
    <h2 class="brand-title">` + html.EscapeString(emissorNomComercial) + `</h2>
    <div style="font-weight: 600; color: #475569;">` + html.EscapeString(emissorNom) + `</div>
    <div style="color: #64748b; font-size: 11px;">CIF/NIF: ` + html.EscapeString(emissorCIF) + `</div>
  </div>
  <div class="doc-badge">
    <h1>` + html.EscapeString(titolDoc) + `</h1>
    <div class="doc-num">` + html.EscapeString(numFactura) + `</div>
  </div>
</div>`)

	if f.TipusFactura == "R1" && f.MotiuRectificacio != "" {
		origRef := "Factura d'origen"
		if f.FacturaOrigenNum != nil && *f.FacturaOrigenNum != "" {
			origRef += " " + *f.FacturaOrigenNum
		}
		buf.WriteString(`
<div class="rect-notice">
  Rectifica la ` + html.EscapeString(origRef) + `. Motiu: ` + html.EscapeString(f.MotiuRectificacio) + `
</div>`)
	}

	buf.WriteString(`
<div class="grid-parties">
  <div class="card-party">
    <h3>Dades Fiscals de l'Emissor</h3>
    <div style="font-weight: 700;">` + html.EscapeString(emissorNom) + `</div>
    <div>` + html.EscapeString(emissorAdreca) + `</div>
    <div>` + html.EscapeString(emissorCP) + ` ` + html.EscapeString(emissorPoblacio) + ` (` + html.EscapeString(emissorProvincia) + `)</div>
    <div>NIF/CIF: ` + html.EscapeString(emissorCIF) + `</div>
    <div>Email: ` + html.EscapeString(emissorEmail) + `</div>
  </div>

  <div class="card-party">
    <h3>Client / Receptor</h3>
    <div style="font-weight: 700;">` + html.EscapeString(clientNom) + `</div>`)
	if clientAdreca != "" {
		buf.WriteString(`<div>` + html.EscapeString(clientAdreca) + `</div>`)
	}
	if clientCP != "" || clientPoblacio != "" || clientProvincia != "" {
		locLine := clientCP + " " + clientPoblacio
		if clientProvincia != "" {
			locLine += " (" + clientProvincia + ")"
		}
		buf.WriteString(`<div>` + html.EscapeString(locLine) + `</div>`)
	}
	buf.WriteString(`
    <div>NIF/CIF: ` + html.EscapeString(clientNif) + `</div>
  </div>
</div>

<div class="meta-grid">
  <div class="meta-item">
    <div class="meta-label">Data d'Emissió</div>
    <div class="meta-val">` + html.EscapeString(f.DataEmissio) + `</div>
  </div>
  <div class="meta-item">
    <div class="meta-label">Data de Venciment</div>
    <div class="meta-val">` + html.EscapeString(f.DataVenciment) + `</div>
  </div>
  <div class="meta-item">
    <div class="meta-label">Període del Servei</div>
    <div class="meta-val">` + html.EscapeString(f.PeriodeInici) + ` a ` + html.EscapeString(f.PeriodeFi) + `</div>
  </div>
  <div class="meta-item">
    <div class="meta-label">Unitat de Negoci</div>
    <div class="meta-val">` + html.EscapeString(f.UnitatNegociNom) + `</div>
  </div>
</div>

<table class="items">
  <thead>
    <tr>
      <th style="width: 55%;">Concepte / Descripció</th>
      <th class="text-right" style="width: 15%;">Base Imposable</th>
      <th class="text-right" style="width: 15%;">IVA (%)</th>
      <th class="text-right" style="width: 15%;">Subtotal</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        <div style="font-weight: 700;">` + html.EscapeString(f.Concepte) + `</div>`)
	if f.DescripcioDetall != "" {
		buf.WriteString(`<div style="font-size: 11px; color: #64748b; margin-top: 2px;">` + html.EscapeString(f.DescripcioDetall) + `</div>`)
	}
	buf.WriteString(`
      </td>
      <td class="text-right">` + fmt.Sprintf("%.2f €", f.BaseImposable) + `</td>
      <td class="text-right">` + formatPct(f.IvaPercentatge) + `</td>
      <td class="text-right">` + fmt.Sprintf("%.2f €", f.BaseImposable) + `</td>
    </tr>
  </tbody>
</table>

<div class="totals-container">
  <div class="totals-box">
    <div class="totals-row">
      <span>Base Imposable</span>
      <span>` + fmt.Sprintf("%.2f €", f.BaseImposable) + `</span>
    </div>
    <div class="totals-row">
      <span>Quota IVA (` + formatPct(f.IvaPercentatge) + `)</span>
      <span>` + fmt.Sprintf("%.2f €", f.IvaImport) + `</span>
    </div>`)

	if f.IrpfImport != 0 {
		buf.WriteString(`
    <div class="totals-row" style="color: #b91c1c;">
      <span>Retenció IRPF (` + formatPct(f.IrpfPercentatge) + `)</span>
      <span>` + fmt.Sprintf("%.2f €", -f.IrpfImport) + `</span>
    </div>`)
	}

	buf.WriteString(`
    <div class="totals-row total-final">
      <span>TOTAL FACTURA</span>
      <span>` + fmt.Sprintf("%.2f €", f.TotalFactura) + `</span>
    </div>`)

	if f.ImportCobrat > 0 && f.ImportPendent > 0 {
		buf.WriteString(`
    <div class="totals-row" style="color: #047857; font-weight: 700; margin-top: 6px;">
      <span>Pagat a compte</span>
      <span>-` + fmt.Sprintf("%.2f €", f.ImportCobrat) + `</span>
    </div>
    <div class="totals-row" style="color: #b45309; font-weight: 800; border-top: 1px dashed #cbd5e1; padding-top: 6px;">
      <span>PENDENT DE PAGAMENT</span>
      <span>` + fmt.Sprintf("%.2f €", f.ImportPendent) + `</span>
    </div>`)
	}

	buf.WriteString(`
  </div>
</div>`)

	if emissorIban != "" {
		buf.WriteString(`
<div class="payment-box">
  <div class="payment-title">Mètode de Pagament: Transferència Bancària</div>
  <div>Per favor, feu l'ingrés indicant el número de factura <strong>` + html.EscapeString(numFactura) + `</strong> al concepte al següent compte:</div>
  <div class="payment-iban">` + html.EscapeString(emissorIban) + `</div>
</div>`)
	}

	issuedAt := time.Now()
	if f.EmesaAt != nil {
		issuedAt = *f.EmesaAt
	}
	if loc, errLoc := time.LoadLocation("Europe/Madrid"); errLoc == nil {
		issuedAt = issuedAt.In(loc)
	}

	buf.WriteString(`
<div class="footer">
  ` + html.EscapeString(emissorPeu) + `<br>
  Factura emesa electrònicament el ` + issuedAt.Format("02/01/2006 15:04") + `
</div>

</body>
</html>`)

	return buf.Bytes(), nil
}
