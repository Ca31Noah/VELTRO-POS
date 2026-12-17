import { extractTax, toCents } from '@veltro/shared';

export interface CartLine {
  /** Precio unitario de venta en dólares (incluye IVA). */
  salePrice: number;
  quantity: number;
  /** Descuento de la línea en dólares, tal como se escribe en el input. */
  discount: string;
  taxRate: number;
}

export interface LineTotals {
  grossCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  baseCents: number;
}

export interface CartTotals {
  grossCents: number;
  lineDiscountCents: number;
  globalDiscountCents: number;
  netCents: number;
  baseCents: number;
  taxCents: number;
  totalCents: number;
}

export function computeLineTotals(line: CartLine): LineTotals {
  const grossCents = toCents(line.salePrice) * line.quantity;
  const discountCents = Math.min(
    Math.max(toCents(Number(line.discount) || 0), 0),
    grossCents,
  );
  const netCents = grossCents - discountCents;
  const taxCents = extractTax(netCents, line.taxRate);
  return {
    grossCents,
    discountCents,
    netCents,
    taxCents,
    baseCents: netCents - taxCents,
  };
}

/** Totales del carrito: descuentos por línea y descuento global (en dólares). */
export function computeCartTotals(lines: CartLine[], globalDiscount: string): CartTotals {
  let grossCents = 0;
  let lineDiscountCents = 0;
  let taxCents = 0;
  let baseCents = 0;

  for (const line of lines) {
    const totals = computeLineTotals(line);
    grossCents += totals.grossCents;
    lineDiscountCents += totals.discountCents;
    taxCents += totals.taxCents;
    baseCents += totals.baseCents;
  }

  const netCents = grossCents - lineDiscountCents;
  const globalDiscountCents = Math.min(
    Math.max(toCents(Number(globalDiscount) || 0), 0),
    netCents,
  );

  return {
    grossCents,
    lineDiscountCents,
    globalDiscountCents,
    netCents,
    baseCents,
    taxCents,
    totalCents: netCents - globalDiscountCents,
  };
}
