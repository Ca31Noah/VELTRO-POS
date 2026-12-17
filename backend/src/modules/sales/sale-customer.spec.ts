import { BadRequestException } from '@nestjs/common';
import { resolveSaleCustomer } from './sale-customer';

const identified = {
  id: 'customer-1',
  active: true,
  identificationType: 'CEDULA',
};

describe('resolveSaleCustomer', () => {
  it('returns null for consumidor final even if a customer was sent', () => {
    expect(resolveSaleCustomer('CONSUMIDOR_FINAL', 'customer-1', identified)).toBeNull();
    expect(resolveSaleCustomer('CONSUMIDOR_FINAL', undefined, null)).toBeNull();
  });

  it('returns the customer id for a valid factura', () => {
    expect(resolveSaleCustomer('FACTURA', 'customer-1', identified)).toBe('customer-1');
  });

  it('rejects a factura without customer', () => {
    expect(() => resolveSaleCustomer('FACTURA', undefined, null)).toThrow(BadRequestException);
    expect(() => resolveSaleCustomer('FACTURA', 'customer-1', null)).toThrow(BadRequestException);
  });

  it('rejects an inactive customer', () => {
    expect(() =>
      resolveSaleCustomer('FACTURA', 'customer-1', { ...identified, active: false }),
    ).toThrow(BadRequestException);
  });

  it('rejects a customer without cédula or RUC', () => {
    expect(() =>
      resolveSaleCustomer('FACTURA', 'customer-1', {
        ...identified,
        identificationType: 'CONSUMIDOR_FINAL',
      }),
    ).toThrow(BadRequestException);
  });
});
