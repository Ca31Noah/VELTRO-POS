import { BadRequestException } from '@nestjs/common';
import type { DocumentType } from '@veltro/shared';

export interface SaleCustomerRecord {
  id: string;
  active: boolean;
  identificationType: string;
}

/**
 * Regla de identificación del comprador, aplicada en el backend:
 * - CONSUMIDOR_FINAL: nunca se asocia un cliente particular a la venta;
 * - FACTURA: se exige un cliente activo identificado con cédula o RUC.
 */
export function resolveSaleCustomer(
  documentType: DocumentType,
  customerId: string | undefined,
  customer: SaleCustomerRecord | null,
): string | null {
  if (documentType === 'CONSUMIDOR_FINAL') return null;

  if (!customerId || !customer) {
    throw new BadRequestException(
      'Para factura electrónica debe identificar al cliente con cédula o RUC',
    );
  }
  if (!customer.active) {
    throw new BadRequestException('Cliente inválido o inactivo');
  }
  if (customer.identificationType !== 'CEDULA' && customer.identificationType !== 'RUC') {
    throw new BadRequestException(
      'Para factura electrónica el cliente debe tener cédula o RUC',
    );
  }
  return customer.id;
}
