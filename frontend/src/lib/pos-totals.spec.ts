import { describe, expect, it } from 'vitest';
import { computeCartTotals, computeLineTotals } from './pos-totals';

const IVA_15 = 15;

describe('computeLineTotals', () => {
  it('extracts IVA from a gross line without discount', () => {
    // 2 x $0.50 = $1.00; IVA 15% = $0.13; base = $0.87
    const totals = computeLineTotals({
      salePrice: 0.5,
      quantity: 2,
      discount: '',
      taxRate: IVA_15,
    });
    expect(totals).toEqual({
      grossCents: 100,
      discountCents: 0,
      netCents: 100,
      taxCents: 13,
      baseCents: 87,
    });
  });

  it('applies the line discount before extracting IVA', () => {
    // $1.00 - $0.20 = $0.80; IVA 15% = $0.10; base = $0.70
    const totals = computeLineTotals({
      salePrice: 1,
      quantity: 1,
      discount: '0.20',
      taxRate: IVA_15,
    });
    expect(totals.netCents).toBe(80);
    expect(totals.taxCents).toBe(10);
    expect(totals.baseCents).toBe(70);
  });

  it('clamps the discount to the line gross', () => {
    const totals = computeLineTotals({
      salePrice: 1,
      quantity: 1,
      discount: '5',
      taxRate: IVA_15,
    });
    expect(totals.discountCents).toBe(100);
    expect(totals.netCents).toBe(0);
  });
});

describe('computeCartTotals', () => {
  it('returns zeros for an empty cart', () => {
    expect(computeCartTotals([], '')).toEqual({
      grossCents: 0,
      lineDiscountCents: 0,
      globalDiscountCents: 0,
      netCents: 0,
      baseCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('adds lines and applies the global discount to the total', () => {
    const totals = computeCartTotals(
      [
        { salePrice: 0.5, quantity: 2, discount: '', taxRate: IVA_15 },
        { salePrice: 1, quantity: 1, discount: '0.20', taxRate: IVA_15 },
      ],
      '0.10',
    );
    expect(totals.grossCents).toBe(200);
    expect(totals.lineDiscountCents).toBe(20);
    expect(totals.netCents).toBe(180);
    expect(totals.globalDiscountCents).toBe(10);
    expect(totals.totalCents).toBe(170);
    expect(totals.taxCents).toBe(23); // 13 + 10
    expect(totals.baseCents).toBe(157); // 87 + 70
  });

  it('clamps the global discount to the net total', () => {
    const totals = computeCartTotals(
      [{ salePrice: 1, quantity: 1, discount: '', taxRate: IVA_15 }],
      '99',
    );
    expect(totals.globalDiscountCents).toBe(100);
    expect(totals.totalCents).toBe(0);
  });
});
