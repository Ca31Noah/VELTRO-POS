/**
 * Clave de acceso del SRI (49 dígitos).
 *
 * Composición oficial (Ficha Técnica de Comprobantes Electrónicos, versión 2.34):
 * fecha de emisión (8) + tipo de comprobante (2) + RUC (13) + ambiente (1) +
 * serie establecimiento+punto de emisión (6) + secuencial (9) + código numérico (8) +
 * tipo de emisión (1) + dígito verificador (1).
 */

export type SriEnvironment = 'TEST' | 'PRODUCTION';

export interface AccessKeyInput {
  /** Fecha de emisión del comprobante. */
  issueDate: Date;
  /** Código del tipo de comprobante (01 = factura). */
  documentType: string;
  /** RUC del emisor (13 dígitos). */
  ruc: string;
  environment: SriEnvironment;
  /** Código de establecimiento (3 dígitos). */
  establishment: string;
  /** Código de punto de emisión (3 dígitos). */
  emissionPoint: string;
  /** Número secuencial del comprobante (9 dígitos). */
  sequential: number | string;
  /** Código numérico de seguridad (8 dígitos). */
  numericCode: string;
  /** Tipo de emisión (1 = normal). */
  emissionType?: string;
}

const ENVIRONMENT_CODE: Record<SriEnvironment, string> = {
  TEST: '1',
  PRODUCTION: '2',
};

function exactDigits(value: string, length: number, field: string): string {
  if (!new RegExp(`^\\d{${length}}$`).test(value)) {
    throw new Error(`Campo inválido para la clave de acceso: ${field} debe tener ${length} dígitos`);
  }
  return value;
}

function paddedDigits(value: number | string, length: number, field: string): string {
  const padded = String(value).padStart(length, '0');
  if (padded.length !== length || !/^\d+$/.test(padded)) {
    throw new Error(`Campo inválido para la clave de acceso: ${field} debe tener ${length} dígitos`);
  }
  return padded;
}

/**
 * Dígito verificador módulo 11 con pesos 2..7 de derecha a izquierda.
 * Si el resultado es 11 se usa 0 y si es 10 se usa 1.
 */
export function mod11CheckDigit(base: string): number {
  if (!/^\d+$/.test(base)) {
    throw new Error('La base del dígito verificador debe ser numérica');
  }
  let sum = 0;
  let weight = 2;
  for (let index = base.length - 1; index >= 0; index -= 1) {
    sum += Number(base[index]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }
  const remainder = sum % 11;
  const digit = 11 - remainder;
  if (digit === 11) return 0;
  if (digit === 10) return 1;
  return digit;
}

function formatIssueDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).padStart(4, '0');
  return `${day}${month}${year}`;
}

export function buildAccessKey(input: AccessKeyInput): string {
  const base = [
    formatIssueDate(input.issueDate),
    exactDigits(input.documentType, 2, 'tipo de comprobante'),
    exactDigits(input.ruc, 13, 'RUC'),
    ENVIRONMENT_CODE[input.environment],
    exactDigits(input.establishment, 3, 'establecimiento'),
    exactDigits(input.emissionPoint, 3, 'punto de emisión'),
    paddedDigits(input.sequential, 9, 'secuencial'),
    exactDigits(input.numericCode, 8, 'código numérico'),
    exactDigits(input.emissionType ?? '1', 1, 'tipo de emisión'),
  ].join('');

  return `${base}${mod11CheckDigit(base)}`;
}
