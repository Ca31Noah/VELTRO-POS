import { buildInvoiceXml, escapeXml, ivaPercentageCode } from './invoice-xml';
import type { InvoiceXmlInput } from './invoice-xml';

function baseInput(overrides: Partial<InvoiceXmlInput> = {}): InvoiceXmlInput {
  return {
    environment: 'TEST',
    accessKey: '1507202601179001234500110010010000000011234567811',
    issueDate: new Date(2026, 6, 15),
    company: {
      ruc: '1790012345001',
      legalName: 'VELTRO POS S.A.',
      tradeName: 'VELTRO',
      address: 'Av. Amazonas 123, Quito',
      establishment: '001',
      emissionPoint: '001',
      accountingRequired: true,
    },
    buyer: {
      identificationType: 'CONSUMIDOR_FINAL',
      identification: '9999999999999',
      name: 'CONSUMIDOR FINAL',
    },
    lines: [
      {
        code: 'P-001',
        description: 'Café molido 500 g',
        quantity: 2,
        unitPriceWithoutTax: 2.757391,
        discount: 0,
        taxRate: 15,
        taxAmount: 0.83,
        subtotal: 5.51,
      },
    ],
    subtotal: 5.51,
    discount: 0,
    tax: 0.83,
    total: 6.34,
    paymentMethod: 'CASH',
    ...overrides,
  };
}

describe('ivaPercentageCode', () => {
  it('mapea las tarifas del catálogo oficial', () => {
    expect(ivaPercentageCode(0)).toBe('0');
    expect(ivaPercentageCode(12)).toBe('2');
    expect(ivaPercentageCode(14)).toBe('3');
    expect(ivaPercentageCode(15)).toBe('4');
    expect(ivaPercentageCode(5)).toBe('5');
    expect(ivaPercentageCode(13)).toBe('10');
  });

  it('rechaza una tarifa fuera del catálogo', () => {
    expect(() => ivaPercentageCode(9)).toThrow(/catálogo/);
  });
});

describe('escapeXml', () => {
  it('escapa los caracteres reservados', () => {
    expect(escapeXml(`<a & "b" 'c'>`)).toBe('&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;');
  });
});

describe('buildInvoiceXml', () => {
  it('genera una factura con la estructura tributaria obligatoria', () => {
    const xml = buildInvoiceXml(baseInput());
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<factura id="comprobante" version="2.1.0"');
    expect(xml).toContain('<ambiente>1</ambiente>');
    expect(xml).toContain('<tipoEmision>1</tipoEmision>');
    expect(xml).toContain('<codDoc>01</codDoc>');
    expect(xml).toContain('<secuencial>000000001</secuencial>');
    expect(xml).toContain('<fechaEmision>15/07/2026</fechaEmision>');
    expect(xml).toContain('<tipoIdentificacionComprador>07</tipoIdentificacionComprador>');
    expect(xml).toContain('<identificacionComprador>9999999999999</identificacionComprador>');
    expect(xml).toContain('<codigoPorcentaje>4</codigoPorcentaje>');
    expect(xml).toContain('<tarifa>15.00</tarifa>');
    expect(xml).toContain('<importeTotal>6.34</importeTotal>');
    expect(xml).toContain('<formaPago>01</formaPago>');
    expect(xml).toContain('<moneda>DOLAR</moneda>');
  });

  it('usa el ambiente de producción y la forma de pago de tarjeta', () => {
    const xml = buildInvoiceXml(
      baseInput({ environment: 'PRODUCTION', paymentMethod: 'CARD' }),
    );
    expect(xml).toContain('<ambiente>2</ambiente>');
    expect(xml).toContain('<formaPago>19</formaPago>');
  });

  it('escapa los datos del emisor y del comprador', () => {
    const xml = buildInvoiceXml(
      baseInput({
        company: {
          ruc: '1790012345001',
          legalName: 'A & B <C>',
          address: 'Calle "Principal"',
          establishment: '001',
          emissionPoint: '001',
          accountingRequired: false,
        },
        buyer: {
          identificationType: 'CEDULA',
          identification: '1712345678',
          name: 'Pérez & Hnos.',
        },
      }),
    );
    expect(xml).toContain('A &amp; B &lt;C&gt;');
    expect(xml).toContain('Pérez &amp; Hnos.');
    expect(xml).toContain('<tipoIdentificacionComprador>05</tipoIdentificacionComprador>');
    expect(xml).toContain('<obligadoContabilidad>NO</obligadoContabilidad>');
  });

  it('agrupa los impuestos por tarifa en totalConImpuestos', () => {
    const xml = buildInvoiceXml(
      baseInput({
        lines: [
          {
            code: 'A',
            description: 'Con IVA',
            quantity: 1,
            unitPriceWithoutTax: 10,
            discount: 0,
            taxRate: 15,
            taxAmount: 1.5,
            subtotal: 10,
          },
          {
            code: 'B',
            description: 'Exento',
            quantity: 1,
            unitPriceWithoutTax: 5,
            discount: 0,
            taxRate: 0,
            taxAmount: 0,
            subtotal: 5,
          },
        ],
        subtotal: 15,
        tax: 1.5,
        total: 16.5,
      }),
    );
    expect(xml).toContain(
      '<totalImpuesto><codigo>2</codigo><codigoPorcentaje>4</codigoPorcentaje><baseImponible>10.00</baseImponible><tarifa>15.00</tarifa><valor>1.50</valor></totalImpuesto>',
    );
    expect(xml).toContain(
      '<totalImpuesto><codigo>2</codigo><codigoPorcentaje>0</codigoPorcentaje><baseImponible>5.00</baseImponible><tarifa>0.00</tarifa><valor>0.00</valor></totalImpuesto>',
    );
  });
});
