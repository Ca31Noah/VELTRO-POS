import { fromCents, DOCUMENT_TYPE_LABELS, type DocumentType } from '@veltro/shared';
import type { Customer } from '../../lib/types';
import { computeLineTotals, type CartTotals } from '../../lib/pos-totals';
import { formatMoney, paymentMethodLabel } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/modal';
import type { CartItem } from './types';

interface SaleConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  submitting: boolean;
  items: CartItem[];
  totals: CartTotals;
  documentType: DocumentType;
  customer: Customer | null;
  paymentMethod: string;
  cashReceived: string;
  changeCents: number;
}

export function SaleConfirmModal({
  open,
  onClose,
  onConfirm,
  submitting,
  items,
  totals,
  documentType,
  customer,
  paymentMethod,
  cashReceived,
  changeCents,
}: SaleConfirmModalProps) {
  const cashRequired = paymentMethod === 'CASH';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirmar venta"
      description="Revisa el detalle antes de registrar la operación."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Volver y editar
          </Button>
          <Button loading={submitting} onClick={onConfirm}>
            Confirmar venta · {formatMoney(fromCents(totals.totalCents))}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={documentType === 'FACTURA' ? 'info' : 'success'}>
            {DOCUMENT_TYPE_LABELS[documentType]}
          </Badge>
          <Badge>{paymentMethodLabel(paymentMethod)}</Badge>
          {documentType === 'FACTURA' && customer && (
            <Badge tone="success">
              {customer.name} · {customer.identification}
            </Badge>
          )}
        </div>

        <ul className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
          {items.map((item) => {
            const line = computeLineTotals({
              salePrice: item.product.salePrice,
              quantity: item.quantity,
              discount: item.discount,
              taxRate: item.product.taxRate,
            });
            return (
              <li
                key={item.product.id}
                className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-xs last:border-b-0 dark:border-slate-800"
              >
                <span className="min-w-0 flex-1 truncate font-medium text-slate-700 dark:text-slate-200">
                  {item.product.name}
                </span>
                <span className="text-slate-400">x{item.quantity}</span>
                {line.discountCents > 0 && (
                  <span className="text-rose-500">
                    -{formatMoney(fromCents(line.discountCents))}
                  </span>
                )}
                <span className="w-16 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                  {formatMoney(fromCents(line.netCents))}
                </span>
              </li>
            );
          })}
        </ul>

        <dl className="space-y-1 text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-500">Subtotal (base imponible)</dt>
            <dd className="tabular-nums">{formatMoney(fromCents(totals.baseCents))}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">IVA</dt>
            <dd className="tabular-nums">{formatMoney(fromCents(totals.taxCents))}</dd>
          </div>
          {totals.lineDiscountCents + totals.globalDiscountCents > 0 && (
            <div className="flex justify-between text-rose-600 dark:text-rose-400">
              <dt>Descuentos</dt>
              <dd className="tabular-nums">
                -{formatMoney(fromCents(totals.lineDiscountCents + totals.globalDiscountCents))}
              </dd>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold dark:border-slate-700">
            <dt>Total a pagar</dt>
            <dd className="tabular-nums">{formatMoney(fromCents(totals.totalCents))}</dd>
          </div>
          {cashRequired && (
            <>
              <div className="flex justify-between">
                <dt className="text-slate-500">Efectivo recibido</dt>
                <dd className="tabular-nums">{formatMoney(Number(cashReceived) || 0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Cambio</dt>
                <dd className="tabular-nums">{formatMoney(changeCents / 100)}</dd>
              </div>
            </>
          )}
        </dl>
      </div>
    </Modal>
  );
}
