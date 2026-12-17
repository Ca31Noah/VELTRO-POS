import { toCents } from '@veltro/shared';

/**
 * Atajo de cobro del POS: "0*" cobra asumiendo el total exacto y "0*20" cobra
 * asumiendo un billete de $20. Devuelve el efectivo recibido en centavos, o
 * null si el texto no es el atajo.
 */
export function parseCashShortcut(raw: string, totalCents: number): number | null {
  const match = /^\s*0\s*\*\s*(\d{1,6}(?:[.,]\d{1,2})?)?\s*$/.exec(raw);
  if (!match) return null;
  if (!match[1]) return totalCents;
  return toCents(Number(match[1].replace(',', '.')));
}
