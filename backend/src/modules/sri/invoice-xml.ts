/**
 * Construcción del XML de factura del SRI (esquema factura v2.1.0).
 *
 * Catálogos tomados de la Ficha Técnica de Comprobantes Electrónicos v2.34:
 * - Tabla 17 (tarifa de IVA): 0% -> 0, 12% -> 2, 14% -> 3, 15% -> 4, 5% -> 5, 13% -> 10.
 * - Tabla 24 (formas de pago): 01 efectivo, 16 débito, 19 crédito, 20 otros.
 * - Tabla 6 (identificación del comprador): 04 RUC, 05 cédula, 06 pasaporte,
 *   07 consumidor final, 08 identificación del exterior.
 */

export type SriEnvironment = 'TEST' | 'PRODUCTION';
export type BuyerIdentificationType =
  | 'RUC'
  | 'CEDULA'
  | 'PASAPORTE'
  | 'CONSUMIDOR_FINAL'
  | 'EXTERIOR';
export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';

export interface InvoiceCompany {
  ruc: string;
  legalName: string;
  tradeName?: string | null;
  address: string;
  establishment: string;
  emissionPoint: string;
  contributorSpecial?: string | null;
  accountingRequired: boolean;
}

export interface InvoiceBuyer {
  identificationType: BuyerIdentificationType;
  identification: string;
  name: string;
  address?: string | null;
}

export interface InvoiceLine {
  code: string;
  description: string;
  quantity: number;
  /** Precio unitario sin IVA. */
  unitPriceWithoutTax: number;
  /** Descuento sin IVA. */
  discount: number;
  /** Tarifa de IVA en porcentaje (15 = 15%). */
  taxRate: number;
  taxAmount: number;
  /** Base imponible de la línea (sin IVA). */
  subtotal: number;
}

export interface InvoiceXmlInput {
  environment: SriEnvironment;
  accessKey: string;
  issueDate: Date;
  company: InvoiceCompany;
  buyer: InvoiceBuyer;
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  additionalInfo?: Array<{ name: string; value: string }>;
}

const IVA_PERCENTAGE_CODE: Record<string, string> = {
  '0': '0',
  '12': '2',
  '14': '3',
  '15': '4',
  '5': '5',
  '13': '10',
};

const BUYER_IDENTIFICATION_CODE: Record<BuyerIdentificationType, string> = {
  RUC: '04',
  CEDULA: '05',
  PASAPORTE: '06',
  CONSUMIDOR_FINAL: '07',
  EXTERIOR: '08',
};

const PAYMENT_METHOD_CODE: Record<PaymentMethod, string> = {
  CASH: '01',
  CARD: '19',
  TRANSFER: '20',
  OTHER: '20',
};

const CONSUMIDOR_FINAL_ID = '9999999999999';

export function ivaPercentageCode(taxRate: number): string {
  const key = String(Number(taxRate));
  const code = IVA_PERCENTAGE_CODE[key];
  if (code === undefined) {
    throw new Error(`Tarifa de IVA sin código en el catálogo del SRI: ${taxRate}%`);
  }
  return code;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function money(value: number): string {
  return value.toFixed(2);
}

function quantity(value: number): string {
  return value.toFixed(6);
}

function price(value: number): string {
  return value.toFixed(6);
}

function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function tag(name: string, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return `<${name}>${escapeXml(String(value))}</${name}>`;
}

interface TaxGroup {
  rate: number;
  code: string;
  base: number;
  value: number;
}

function groupTaxes(lines: InvoiceLine[]): TaxGroup[] {
  const groups = new Map<string, TaxGroup>();
  for (const line of lines) {
    const code = ivaPercentageCode(line.taxRate);
    const current = groups.get(code) ?? {
      rate: line.taxRate,
      code,
      base: 0,
      value: 0,
    };
    current.base += line.subtotal;
    current.value += line.taxAmount;
    groups.set(code, current);
  }
  return [...groups.values()];
}

export function buildInvoiceXml(input: InvoiceXmlInput): string {
  const { company, buyer, lines } = input;
  const environmentCode = input.environment === 'PRODUCTION' ? '2' : '1';
  const seqMatch = input.accessKey.slice(30, 39);
  const buyerType = buyer.identificationType;
  const buyerId =
    buyerType === 'CONSUMIDOR_FINAL' ? CONSUMIDOR_FINAL_ID : buyer.identification;
  const buyerName = buyerType === 'CONSUMIDOR_FINAL' ? 'CONSUMIDOR FINAL' : buyer.name;
  const taxGroups = groupTaxes(lines);

  const details = lines
    .map((line) => {
      const code = ivaPercentageCode(line.taxRate);
      return [
        '<detalle>',
        tag('codigoPrincipal', line.code),
        tag('descripcion', line.description),
        tag('cantidad', quantity(line.quantity)),
        tag('precioUnitario', price(line.unitPriceWithoutTax)),
        tag('descuento', money(line.discount)),
        tag('precioTotalSinImpuesto', money(line.subtotal)),
        '<impuestos><impuesto>',
        tag('codigo', '2'),
        tag('codigoPorcentaje', code),
        tag('tarifa', money(line.taxRate)),
        tag('baseImponible', money(line.subtotal)),
        tag('valor', money(line.taxAmount)),
        '</impuesto></impuestos>',
        '</detalle>',
      ].join('');
    })
    .join('');

  const totalTaxes = taxGroups
    .map((group) =>
      [
        '<totalImpuesto>',
        tag('codigo', '2'),
        tag('codigoPorcentaje', group.code),
        tag('baseImponible', money(group.base)),
        tag('tarifa', money(group.rate)),
        tag('valor', money(group.value)),
        '</totalImpuesto>',
      ].join(''),
    )
    .join('');

  const additional = (input.additionalInfo ?? [])
    .map(
      (item) =>
        `<campoAdicional nombre="${escapeXml(item.name)}">${escapeXml(item.value)}</campoAdicional>`,
    )
    .join('');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<factura id="comprobante" version="2.1.0" xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
    '<infoTributaria>',
    tag('ambiente', environmentCode),
    tag('tipoEmision', '1'),
    tag('razonSocial', company.legalName),
    tag('nombreComercial', company.tradeName),
    tag('ruc', company.ruc),
    tag('claveAcceso', input.accessKey),
    tag('codDoc', '01'),
    tag('estab', company.establishment),
    tag('ptoEmi', company.emissionPoint),
    tag('secuencial', seqMatch),
    tag('dirMatriz', company.address),
    '</infoTributaria>',
    '<infoFactura>',
    tag('fechaEmision', formatDate(input.issueDate)),
    tag('dirEstablecimiento', company.address),
    tag('contribuyenteEspecial', company.contributorSpecial),
    tag('obligadoContabilidad', company.accountingRequired ? 'SI' : 'NO'),
    tag('tipoIdentificacionComprador', BUYER_IDENTIFICATION_CODE[buyerType]),
    tag('razonSocialComprador', buyerName),
    tag('identificacionComprador', buyerId),
    tag('direccionComprador', buyer.address),
    tag('totalSinImpuestos', money(input.subtotal)),
    tag('totalDescuento', money(input.discount)),
    `<totalConImpuestos>${totalTaxes}</totalConImpuestos>`,
    tag('propina', money(0)),
    tag('importeTotal', money(input.total)),
    tag('moneda', 'DOLAR'),
    `<pagos><pago>${tag('formaPago', PAYMENT_METHOD_CODE[input.paymentMethod])}${tag('total', money(input.total))}</pago></pagos>`,
    '</infoFactura>',
    `<detalles>${details}</detalles>`,
    additional ? `<infoAdicional>${additional}</infoAdicional>` : '',
    '</factura>',
  ].join('');
}
