import { calculateLine, calculateSale } from './sale-calculator';

describe('calculateLine', () => {
  it('extrae el IVA de un precio que ya lo incluye', () => {
    const line = calculateLine({ unitPriceCents: 100, quantity: 1, taxRate: 15 });
    // 1.00 con IVA 15% => base 0.87 + IVA 0.13
    expect(line.netCents).toBe(100);
    expect(line.taxCents).toBe(13);
    expect(line.baseCents).toBe(87);
    expect(line.baseCents + line.taxCents).toBe(line.netCents);
  });

  it('multiplica por cantidad y aplica descuento de línea', () => {
    const line = calculateLine({
      unitPriceCents: 250,
      quantity: 3,
      discountCents: 50,
      taxRate: 15,
    });
    expect(line.grossCents).toBe(750);
    expect(line.discountCents).toBe(50);
    expect(line.netCents).toBe(700);
    expect(line.baseCents + line.taxCents).toBe(700);
  });

  it('no permite descuentos mayores al bruto', () => {
    const line = calculateLine({
      unitPriceCents: 100,
      quantity: 1,
      discountCents: 500,
      taxRate: 15,
    });
    expect(line.discountCents).toBe(100);
    expect(line.netCents).toBe(0);
  });

  it('rechaza cantidades inválidas', () => {
    expect(() => calculateLine({ unitPriceCents: 100, quantity: 0, taxRate: 15 })).toThrow();
    expect(() => calculateLine({ unitPriceCents: 100, quantity: 1.5, taxRate: 15 })).toThrow();
  });
});

describe('calculateSale', () => {
  it('suma líneas y aplica descuento global manteniendo el cuadre', () => {
    const totals = calculateSale(
      [
        { unitPriceCents: 100, quantity: 2, taxRate: 15 },
        { unitPriceCents: 50, quantity: 1, taxRate: 0 },
      ],
      30,
    );
    expect(totals.subtotalCents + totals.taxCents - totals.globalDiscountCents).toBe(
      totals.totalCents,
    );
    expect(totals.globalDiscountCents).toBe(30);
    expect(totals.totalCents).toBe(220);
  });

  it('limita el descuento global al total neto', () => {
    const totals = calculateSale([{ unitPriceCents: 100, quantity: 1, taxRate: 15 }], 999);
    expect(totals.globalDiscountCents).toBe(100);
    expect(totals.totalCents).toBe(0);
  });

  it('rechaza una venta sin productos', () => {
    expect(() => calculateSale([])).toThrow();
  });
});
