import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, RefreshCw, Send } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { PaginationMeta, SriInvoice, SriStatus, SriStatusInfo } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';

const STATUS_META: Record<
  SriStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand' }
> = {
  PENDING: { label: 'Pendiente', tone: 'neutral' },
  SIGNED: { label: 'Firmado', tone: 'brand' },
  SENT: { label: 'Enviando', tone: 'brand' },
  RECEIVED: { label: 'Recibido', tone: 'warning' },
  AUTHORIZED: { label: 'Autorizado', tone: 'success' },
  REJECTED: { label: 'Rechazado', tone: 'danger' },
  ERROR: { label: 'Error', tone: 'danger' },
};

export function SriPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const statusQuery = useQuery({
    queryKey: ['sri-status'],
    queryFn: () => api.get<SriStatusInfo>('/sri/status'),
  });
  const listQuery = useQuery({
    queryKey: ['sri-invoices', page],
    queryFn: () =>
      api.get<{ data: SriInvoice[]; meta: PaginationMeta }>(
        `/sri/invoices?page=${page}&pageSize=20`,
      ),
    refetchInterval: 30_000,
  });

  const status = statusQuery.data;

  async function processInvoice(invoice: SriInvoice, retry: boolean) {
    setWorking(invoice.id);
    setMessage(null);
    try {
      await api.post(
        `/sri/invoices/${invoice.id}/${retry ? 'retry' : 'emit'}`,
      );
      await queryClient.invalidateQueries({ queryKey: ['sri-invoices'] });
      setMessage({ tone: 'ok', text: 'Comprobante procesado. Revisa el estado actualizado.' });
    } catch (error) {
      setMessage({
        tone: 'error',
        text: error instanceof ApiError ? error.message : 'No se pudo procesar el comprobante',
      });
    } finally {
      setWorking(null);
    }
  }

  async function openRide(invoice: SriInvoice) {
    try {
      const blob = await api.blob(`/sri/invoices/${invoice.id}/ride`);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setMessage({
        tone: 'error',
        text: error instanceof ApiError ? error.message : 'No se pudo generar el RIDE',
      });
    }
  }

  async function openXml(invoice: SriInvoice) {
    try {
      const result = await api.get<{ xml: string | null }>(`/sri/invoices/${invoice.id}/xml`);
      if (!result.xml) {
        setMessage({ tone: 'error', text: 'El comprobante aún no tiene XML generado.' });
        return;
      }
      const blob = new Blob([result.xml], { type: 'application/xml' });
      window.open(URL.createObjectURL(blob), '_blank');
    } catch (error) {
      setMessage({
        tone: 'error',
        text: error instanceof ApiError ? error.message : 'No se pudo abrir el XML',
      });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Facturación SRI"
        description="Comprobantes electrónicos, firma y autorización del SRI."
      />

      {status && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader title="Emisor" />
            <div className="space-y-1 p-5 text-sm">
              <p className="font-semibold">{status.legalName}</p>
              <p className="text-slate-500 dark:text-slate-400">
                RUC: {status.rucConfigured ? status.ruc : 'sin configurar'}
              </p>
              <p className="text-xs text-slate-400">
                Serie {status.establishment}-{status.emissionPoint}
              </p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Ambiente" />
            <div className="space-y-2 p-5">
              <Badge tone={status.environment === 'PRODUCTION' ? 'success' : 'warning'}>
                {status.environment === 'PRODUCTION' ? 'Producción' : 'Pruebas'}
              </Badge>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Se configura en Configuración → Tributación.
              </p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Firma electrónica" />
            <div className="space-y-2 p-5 text-sm">
              <Badge tone={status.certificate.configured ? 'success' : 'warning'}>
                {status.certificate.configured ? 'Configurada' : 'Pendiente'}
              </Badge>
              {status.certificate.expiresAt && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vence: {formatDateTime(status.certificate.expiresAt)}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cárguela en Configuración → Firma electrónica.
              </p>
            </div>
          </Card>
        </div>
      )}

      {message && (
        <p
          className={
            message.tone === 'ok'
              ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
              : 'rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400'
          }
        >
          {message.text}
        </p>
      )}

      <Card>
        <CardHeader
          title="Comprobantes"
          subtitle="Cada venta genera un comprobante electrónico."
        />
        {listQuery.isLoading ? (
          <LoadingBlock label="Cargando comprobantes…" />
        ) : !listQuery.data || listQuery.data.data.length === 0 ? (
          <EmptyState
            title="Sin comprobantes"
            description="Registra una venta para que se genere su comprobante electrónico."
            icon={FileText}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                  <th className="px-4 py-3 font-semibold">Fecha</th>
                  <th className="px-4 py-3 font-semibold">Venta</th>
                  <th className="px-4 py-3 font-semibold">Cliente</th>
                  <th className="px-4 py-3 font-semibold">Clave de acceso</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.data.map((invoice) => {
                  const meta = STATUS_META[invoice.status];
                  return (
                    <tr
                      key={invoice.id}
                      className="border-b border-slate-50 text-sm last:border-0 dark:border-slate-800/60"
                    >
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(invoice.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{invoice.sale.number}</p>
                        <p className="text-xs text-slate-400">${invoice.sale.total.toFixed(2)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {invoice.sale.customer?.name ?? 'Consumidor final'}
                      </td>
                      <td className="px-4 py-3">
                        <code className="text-[11px] text-slate-500 dark:text-slate-400">
                          {invoice.accessKey.slice(0, 12)}…{invoice.accessKey.slice(-6)}
                        </code>
                        {invoice.errorMessage && (
                          <p className="mt-1 max-w-xs text-[11px] text-rose-500">
                            {invoice.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {invoice.status !== 'AUTHORIZED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              loading={working === invoice.id}
                              onClick={() =>
                                processInvoice(invoice, invoice.status !== 'PENDING')
                              }
                            >
                              {invoice.status === 'PENDING' ? (
                                <Send className="h-3.5 w-3.5" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              {invoice.status === 'PENDING' ? 'Emitir' : 'Reintentar'}
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => openRide(invoice)}>
                            RIDE
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openXml(invoice)}>
                            XML
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination meta={listQuery.data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
