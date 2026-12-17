import { extractTax } from '@veltro/shared';

/**
 * Cálculo de totales de una venta.
 *
 * Los precios de venta son precios finales al consumidor (incluyen IVA), como se
 * muestra en una tienda. El impuesto se extrae del importe neto de cada línea y
 * se expone desglosado para el comprobante.
 */
export interface SaleLineInput {
  unitPriceCents: number;
  quantity: number;
  discountCents?: number;
  taxRate: number;
}

export interface SaleLineTotals {
  grossCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  baseCents: number;
}

export interface SaleTotals {
  lines: SaleLineTotals[];
  lineDiscountCents: number;
  globalDiscountCents: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
}

export function calculateLine(input: SaleLineInput): SaleLineTotals {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error('Cantidad inválida');
  }
  if (!Number.isInteger(input.unitPriceCents) || input.unitPriceCents < 0) {
    throw new Error('Precio inválido');
  }
  if (!Number.isFinite(input.taxRate) || input.taxRate < 0 || input.taxRate > 100) {
    throw new Error('Tarifa de impuesto inválida');
  }

  const grossCents = input.unitPriceCents * input.quantity;
  const discountCents = Math.min(Math.max(input.discountCents ?? 0, 0), grossCents);
  const netCents = grossCents - discountCents;
  const taxCents = extractTax(netCents, input.taxRate);

  return {
    grossCents,
    discountCents,
    netCents,
    taxCents,
    baseCents: netCents - taxCents,
  };
}

export function calculateSale(lines: SaleLineInput[], globalDiscountCents = 0): SaleTotals {
  if (lines.length === 0) {
    throw new Error('La venta debe tener al menos un producto');
  }

  const totals = lines.map(calculateLine);
  const netSum = totals.reduce((sum, line) => sum + line.netCents, 0);
  const globalDiscount = Math.min(Math.max(globalDiscountCents, 0), netSum);

  return {
    lines: totals,
    lineDiscountCents: totals.reduce((sum, line) => sum + line.discountCents, 0),
    globalDiscountCents: globalDiscount,
    subtotalCents: totals.reduce((sum, line) => sum + line.baseCents, 0),
    taxCents: totals.reduce((sum, line) => sum + line.taxCents, 0),
    totalCents: netSum - globalDiscount,
  };
}
