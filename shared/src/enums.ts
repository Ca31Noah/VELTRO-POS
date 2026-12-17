export const APP_NAME = 'VELTRO POS';
export const CURRENCY = 'USD';
export const CURRENCY_LOCALE = 'es-EC';

/** IVA vigente en Ecuador por defecto (%). Configurable por producto y por negocio. */
export const DEFAULT_TAX_RATE = 15;

/**
 * Enums como objetos constantes (no `enum` de TypeScript) para que sus valores
 * sean literales de cadena compatibles con los enums generados por Prisma.
 */
export const Role = { ADMIN: 'ADMIN', SELLER: 'SELLER' } as const;
export type Role = (typeof Role)[keyof typeof Role];

export const MovementType = {
  ENTRY: 'ENTRY',
  EXIT: 'EXIT',
  ADJUSTMENT: 'ADJUSTMENT',
  SALE: 'SALE',
  RETURN: 'RETURN',
} as const;
export type MovementType = (typeof MovementType)[keyof typeof MovementType];

export const PaymentMethod = {
  CASH: 'CASH',
  CARD: 'CARD',
  TRANSFER: 'TRANSFER',
  OTHER: 'OTHER',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const SaleStatus = { COMPLETED: 'COMPLETED', VOIDED: 'VOIDED' } as const;
export type SaleStatus = (typeof SaleStatus)[keyof typeof SaleStatus];

export const CashStatus = { OPEN: 'OPEN', CLOSED: 'CLOSED' } as const;
export type CashStatus = (typeof CashStatus)[keyof typeof CashStatus];

export const CashMovementType = {
  OPENING: 'OPENING',
  IN: 'IN',
  OUT: 'OUT',
  SALE: 'SALE',
  EXPENSE: 'EXPENSE',
  SALE_VOID: 'SALE_VOID',
} as const;
export type CashMovementType = (typeof CashMovementType)[keyof typeof CashMovementType];

export const IdentificationType = {
  CONSUMIDOR_FINAL: 'CONSUMIDOR_FINAL',
  CEDULA: 'CEDULA',
  RUC: 'RUC',
  PASAPORTE: 'PASAPORTE',
} as const;
export type IdentificationType = (typeof IdentificationType)[keyof typeof IdentificationType];

/** Tipo de comprobante elegido en el punto de venta. */
export const DocumentType = {
  CONSUMIDOR_FINAL: 'CONSUMIDOR_FINAL',
  FACTURA: 'FACTURA',
} as const;
export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  CONSUMIDOR_FINAL: 'Consumidor final',
  FACTURA: 'Factura electrónica',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  OTHER: 'Otro',
};

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  ENTRY: 'Entrada',
  EXIT: 'Salida',
  ADJUSTMENT: 'Ajuste',
  SALE: 'Venta',
  RETURN: 'Devolución',
};

export const IDENTIFICATION_TYPE_LABELS: Record<IdentificationType, string> = {
  CONSUMIDOR_FINAL: 'Consumidor final',
  CEDULA: 'Cédula',
  RUC: 'RUC',
  PASAPORTE: 'Pasaporte',
};

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  SELLER: 'Vendedor',
};
