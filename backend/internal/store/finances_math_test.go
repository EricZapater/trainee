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
