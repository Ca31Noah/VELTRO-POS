import type { IdentificationType } from './enums';

/**
 * Dígito verificador módulo 10 usado por la cédula ecuatoriana y por el RUC
 * de entidades públicas. `digits` son los dígitos previos al verificador.
 */
function mod10CheckDigit(digits: string): number {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let product = Number(digits[index]) * (index % 2 === 0 ? 2 : 1);
    if (product >= 10) product -= 9;
    sum += product;
  }
  return (10 - (sum % 10)) % 10;
}

/** Valida la cédula ecuatoriana: 10 dígitos, provincia válida y módulo 10. */
export function isValidCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false;
  const province = Number(value.slice(0, 2));
  if (province < 1 || province > 24) return false;
  if (Number(value[2]) > 5) return false;
  return mod10CheckDigit(value.slice(0, 9)) === Number(value[9]);
}

/**
 * Valida el RUC ecuatoriano (13 dígitos):
 * - tercer dígito 0-5: persona natural (los primeros 10 dígitos son cédula);
 * - tercer dígito 6: entidad pública (módulo 10);
 * - tercer dígito 9: sociedad privada (módulo 11).
 */
export function isValidRuc(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const province = Number(value.slice(0, 2));
  if (province < 1 || province > 24) return false;

  const third = Number(value[2]);
  if (third <= 5) return isValidCedula(value.slice(0, 10));
  if (third === 6) return mod10CheckDigit(value.slice(0, 8)) === Number(value[8]);
  if (third === 9) {
    const coefficients = [4, 3, 2, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let index = 0; index < 9; index += 1) {
      sum += Number(value[index]) * coefficients[index];
    }
    const remainder = sum % 11;
    const check = remainder === 0 ? 0 : 11 - remainder;
    return check === Number(value[9]);
  }
  return false;
}

/** Valida la identificación según su tipo (cédula, RUC o pasaporte). */
export function isValidIdentification(
  type: IdentificationType,
  value: string,
): boolean {
  const trimmed = value.trim();
  switch (type) {
    case 'CEDULA':
      return isValidCedula(trimmed);
    case 'RUC':
      return isValidRuc(trimmed);
    case 'PASAPORTE':
      return /^[A-Za-z0-9-]{5,20}$/.test(trimmed);
    default:
      return trimmed.length > 0;
  }
}
