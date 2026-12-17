import { clsx, type ClassValue } from 'clsx';

export { formatMoney } from '@veltro/shared';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayInput(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function newIdempotencyKey(): string {
  return newId();
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'CASH':
      return 'Efectivo';
    case 'CARD':
      return 'Tarjeta';
    case 'TRANSFER':
      return 'Transferencia';
    default:
      return 'Otro';
  }
}

/** Etiqueta del estado REAL del comprobante electrónico (nunca finge autorización). */
export function sriStatusLabel(status: string): string {
  switch (status) {
    case 'PENDING':
      return 'Pendiente de envío';
    case 'SIGNED':
      return 'Firmada, pendiente de envío';
    case 'SENT':
      return 'Enviada, en proceso';
    case 'RECEIVED':
      return 'Recibida por el SRI, en proceso';
    case 'AUTHORIZED':
      return 'Autorizada por el SRI';
    case 'REJECTED':
      return 'Rechazada por el SRI';
    case 'ERROR':
      return 'Error de envío';
    default:
      return status;
  }
}

export function movementTypeLabel(type: string): string {
  switch (type) {
    case 'ENTRY':
      return 'Entrada';
    case 'EXIT':
      return 'Salida';
    case 'ADJUSTMENT':
      return 'Ajuste';
    case 'SALE':
      return 'Venta';
    case 'RETURN':
      return 'Devolución';
    default:
      return type;
  }
}
