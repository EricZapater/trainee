package store

import (
	"math"
	"testing"

	"trainee-backend/internal/models"
)

func TestAllocateAmountsByPercentExactSum(t *testing.T) {
	cases := []struct {
		name  string
		total float64
		pcts  []float64
		want  float64
	}{
		{"three_equal", 100.00, []float64{33.33, 33.33, 33.34}, 100.00},
		{"three_thirds", 100.00, []float64{33.3333, 33.3333, 33.3334}, 100.00},
		{"fifty_fifty_odd_cent", 10.01, []float64{50, 50}, 10.01},
		{"four_way", 99.99, []float64{25, 25, 25, 25}, 99.99},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			shares := allocateAmountsByPercent(tc.total, tc.pcts)
			if len(shares) != len(tc.pcts) {
				t.Fatalf("got %d shares, want %d", len(shares), len(tc.pcts))
			}
			sum := 0.0
			for _, s := range shares {
				sum += s
			}
			if math.Abs(sum-tc.want) > 1e-6 {
				t.Fatalf("shares %v sum to %.4f, want %.2f", shares, sum, tc.want)
			}
		})
	}
}

func TestRoundCurrencyDecimalPrecision(t *testing.T) {
	if got := roundCurrency(1.005); got != 1.01 {
		t.Fatalf("roundCurrency(1.005) = %.4f, want 1.01", got)
	}
	if got := roundCurrency(2.675); got != 2.68 {
		t.Fatalf("roundCurrency(2.675) = %.4f, want 2.68", got)
	}
}

func TestComputeVendaAndCompraAmountsDecimal(t *testing.T) {
	pvp := 100.00
	base, ivaPct, ivaImp, _, irpfImp, total, pendent := computeVendaAmounts(models.UpsertFinFacturaVendaRequest{
		TotalPvp:        &pvp,
		IvaPercentatge:  21,
		IrpfPercentatge: 0,
	})
	if base != 82.64 || ivaPct != 21 || ivaImp != 17.36 || irpfImp != 0 || total != 100.00 || pendent != 100.00 {
		t.Fatalf("unexpected reverse VAT result: base=%v iva=%v total=%v pendent=%v", base, ivaImp, total, pendent)
	}

	cBase, _, cIva, _, cIrpf, cTotal := computeCompraAmounts(models.UpsertFinCompraRequest{
		BaseImposable:   100.00,
		IvaPercentatge:  21,
		IrpfPercentatge: 15,
	})
	if cBase != 100.00 || cIva != 21.00 || cIrpf != 15.00 || cTotal != 106.00 {
		t.Fatalf("unexpected compra amounts: base=%v iva=%v irpf=%v total=%v", cBase, cIva, cIrpf, cTotal)
	}
}

func TestReverseCreditNoteAndNegativeCompraAmounts(t *testing.T) {
	// Partial R1 credit note matching bank refund of 50.00€ (21% IVA, 0% IRPF)
	bPos, ivPos, irPos, totPos := computeReverseTotalAmountsPositive(50.00, 21, 0)
	if totPos != 50.00 || math.Abs((bPos+ivPos-irPos)-50.00) > 1e-6 {
		t.Fatalf("unexpected partial credit note (0%% IRPF): base=%v iva=%v irpf=%v tot=%v", bPos, ivPos, irPos, totPos)
	}

	// Partial R1 credit note with IRPF (21% IVA, 15% IRPF)
	bPos2, ivPos2, irPos2, totPos2 := computeReverseTotalAmountsPositive(106.00, 21, 15)
	if totPos2 != 106.00 || math.Abs((bPos2+ivPos2-irPos2)-106.00) > 1e-6 {
		t.Fatalf("unexpected partial credit note (15%% IRPF): base=%v iva=%v irpf=%v tot=%v", bPos2, ivPos2, irPos2, totPos2)
	}

	// Negative supplier credit note (compra)
	negPvp := -100.00
	ncBase, _, ncIva, _, ncIrpf, ncTotal := computeCompraAmounts(models.UpsertFinCompraRequest{
		PreuAmbIva:     &negPvp,
		IvaPercentatge: 21,
	})
	if ncBase != -82.64 || ncIva != -17.36 || ncIrpf != 0 || ncTotal != -100.00 {
		t.Fatalf("unexpected negative compra amounts: base=%v iva=%v irpf=%v total=%v", ncBase, ncIva, ncIrpf, ncTotal)
	}
}
