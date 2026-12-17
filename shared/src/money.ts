/**
 * Utilidades monetarias.
 *
 * Los importes se calculan en centavos (enteros) para evitar errores de
 * punto flotante, y se convierten a dólares solo al presentar o persistir.
 */

export const round2 = (value: number): number => {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
};

export const toCents = (value: number | string): number => {
  const numeric = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(numeric)) {
    throw new Error(`Importe monetario inválido: ${value}`);
  }
  return Math.round(numeric * 100);
};

export const fromCents = (cents: number): number => cents / 100;

export const formatMoney = (value: number | string): string =>
  new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(Number(value));

/** Extrae el IVA contenido en un precio que ya incluye impuesto. */
export const extractTax = (grossCents: number, taxRate: number): number => {
  if (taxRate <= 0) return 0;
  return Math.round((grossCents * taxRate) / (100 + taxRate));
};
