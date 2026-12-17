import { Printer } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { BusinessSettings, Sale } from '../../lib/types';
import { formatDateTime, formatMoney, paymentMethodLabel, sriStatusLabel } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/modal';

interface ReceiptModalProps {
  sale: Sale | null;
  onClose: () => void;
}

export function ReceiptModal({ sale, onClose }: ReceiptModalProps) {
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<BusinessSettings>('/settings'),
    enabled: Boolean(sale),
    staleTime: 5 * 60_000,
  });

  return (
    <Modal
      open={Boolean(sale)}
      onClose={onClose}
      title="Venta registrada"
      description={sale ? `Comprobante ${sale.number}` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Nueva venta
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir
          </Button>
        </>
      }
    >
      {sale && (
        <div id="receipt-print" className="mx-auto max-w-xs font-mono text-[12px] leading-relaxed text-slate-800">
          <div className="text-center">
            <p className="text-sm font-bold tracking-wide">{settings?.businessName ?? 'VELTRO POS'}</p>
            <p className="text-[10px]">Punto de venta · Ecuador</p>
            {settings?.ruc && <p className="text-[10px]">RUC: {settings.ruc}</p>}
            {settings?.address && <p className="text-[10px]">{settings.address}</p>}
            <p className="mt-1 text-[10px]">Comprobante: {sale.number}</p>
            <p className="text-[10px]">{formatDateTime(sale.createdAt)}</p>
            <p className="text-[10px]">Vendedor: {sale.user.name}</p>
          </div>

          <div className="my-2 border-t border-dashed border-slate-400" />

          <p className="text-[10px]">
            Cliente: {sale.customer?.name ?? 'Consumidor final'}
            {sale.customer?.identification ? ` (${sale.customer.identification})` : ''}
          </p>
          <p className="text-[10px]">
            Comprobante: {sale.documentType === 'FACTURA' ? 'Factura electrónica' : 'Consumidor final'}
          </p>

          <div className="my-2 border-t border-dashed border-slate-400" />

          <table className="w-full text-[10px]">
            <thead>
              <tr className="text-left">
                <th className="pb-1 font-semibold">Producto</th>
                <th className="pb-1 text-center font-semibold">Cant</th>
                <th className="pb-1 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={item.id}>
                  <td className="pr-1 align-top">
                    {item.productName}
                    <span className="block text-[9px] text-slate-500">
                      {formatMoney(item.unitPrice)} c/u
                    </span>
                  </td>
                  <td className="text-center align-top">{item.quantity}</td>
                  <td className="text-right align-top">{formatMoney(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="my-2 border-t border-dashed border-slate-400" />

          <div className="space-y-0.5 text-[10px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatMoney(sale.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>IVA</span>
              <span>{formatMoney(sale.tax)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between">
                <span>Descuento</span>
                <span>-{formatMoney(sale.discount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-400 pt-1 text-sm font-bold">
              <span>TOTAL</span>
              <span>{formatMoney(sale.total)}</span>
            </div>
            <div className="flex justify-between pt-1">
              <span>Pago</span>
              <span>{paymentMethodLabel(sale.paymentMethod)}</span>
            </div>
            {sale.paymentMethod === 'CASH' && (
              <>
                <div className="flex justify-between">
                  <span>Recibido</span>
                  <span>{formatMoney(sale.cashReceived ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cambio</span>
                  <span>{formatMoney(sale.change ?? 0)}</span>
                </div>
              </>
            )}
          </div>

          <div className="my-2 border-t border-dashed border-slate-400" />
          <p className="text-center text-[10px]">¡Gracias por su compra!</p>
          <p className="text-center text-[9px] text-slate-500">
            {sale.sriInvoice
              ? `SRI: ${sriStatusLabel(sale.sriInvoice.status)}${
                  sale.sriInvoice.authorizationNumber
                    ? ` · Autorización ${sale.sriInvoice.authorizationNumber}`
                    : ''
                }`
              : 'Comprobante interno de venta · sin comprobante electrónico'}
          </p>
        </div>
      )}
    </Modal>
  );
}
