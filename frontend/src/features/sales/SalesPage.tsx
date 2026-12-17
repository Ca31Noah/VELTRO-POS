import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Eye, ReceiptText, Search } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { Paginated, Sale } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { formatDateTime, formatMoney, paymentMethodLabel, todayInput } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Input, Select } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';

const PAGE_SIZE = 10;

export function SalesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toVoid, setToVoid] = useState<Sale | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (search) params.set('search', search);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (status) params.set('status', status);

  const { data, isLoading } = useQuery({
    queryKey: ['sales', { page, search, from, to, status }],
    queryFn: () => api.get<Paginated<Sale>>(`/sales?${params.toString()}`),
  });

  const { data: detail } = useQuery({
    queryKey: ['sale', detailId],
    queryFn: () => api.get<Sale>(`/sales/${detailId}`),
    enabled: Boolean(detailId),
  });

  async function confirmVoid() {
    if (!toVoid) return;
    setVoiding(true);
    setError(null);
    try {
      await api.post(`/sales/${toVoid.id}/void`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['sale'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-movements'] }),
      ]);
      setToVoid(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo anular la venta');
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ventas"
        description="Historial de comprobantes, cobros y anulaciones."
        actions={
          <Button variant="outline" onClick={() => setFrom(todayInput())}>
            Hoy
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center">
          <form
            className="flex flex-1 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setSearch(searchInput.trim());
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Número de comprobante o cliente…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            <Input
              type="date"
              className="w-40"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              aria-label="Desde"
            />
            <Input
              type="date"
              className="w-40"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              aria-label="Hasta"
            />
            <Select
              className="w-36"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="COMPLETED">Completadas</option>
              <option value="VOIDED">Anuladas</option>
            </Select>
          </div>
        </div>

        {error && (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
            {error}
          </div>
        )}

        {isLoading ? (
          <LoadingBlock label="Cargando ventas…" />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="Sin ventas en el período"
            description="Ajusta los filtros o registra una venta en el punto de venta."
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Comprobante</th>
                  <th className="th-base hidden md:table-cell">Cliente</th>
                  <th className="th-base hidden lg:table-cell">Vendedor</th>
                  <th className="th-base">Pago</th>
                  <th className="th-base hidden sm:table-cell">Fecha</th>
                  <th className="th-base">Estado</th>
                  <th className="th-base text-right">Total</th>
                  <th className="th-base text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((sale) => (
                  <tr key={sale.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="td-base font-semibold text-slate-900 dark:text-white">{sale.number}</td>
                    <td className="td-base hidden md:table-cell">{sale.customer?.name ?? 'Consumidor final'}</td>
                    <td className="td-base hidden lg:table-cell">{sale.user.name}</td>
                    <td className="td-base">
                      <Badge tone="info">{paymentMethodLabel(sale.paymentMethod)}</Badge>
                    </td>
                    <td className="td-base hidden whitespace-nowrap sm:table-cell">
                      {formatDateTime(sale.createdAt)}
                    </td>
                    <td className="td-base">
                      <Badge tone={sale.status === 'COMPLETED' ? 'success' : 'danger'}>
                        {sale.status === 'COMPLETED' ? 'Completada' : 'Anulada'}
                      </Badge>
                    </td>
                    <td className="td-base text-right font-semibold tabular-nums">
                      {formatMoney(sale.total)}
                    </td>
                    <td className="td-base">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label="Ver detalle" onClick={() => setDetailId(sale.id)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        {isAdmin && sale.status === 'COMPLETED' && (
                          <Button variant="ghost" size="icon" aria-label="Anular" onClick={() => setToVoid(sale)}>
                            <Ban className="h-4 w-4 text-rose-500" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={detail ? `Venta ${detail.number}` : 'Detalle de venta'}
        description={detail ? `${formatDateTime(detail.createdAt)} · ${detail.user.name}` : undefined}
        size="lg"
        footer={
          detail?.status === 'COMPLETED' && isAdmin ? (
            <Button variant="danger" onClick={() => { setDetailId(null); setToVoid(detail); }}>
              <Ban className="h-4 w-4" /> Anular venta
            </Button>
          ) : undefined
        }
      >
        {!detail ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Cliente</p>
                <p className="mt-1 font-medium">{detail.customer?.name ?? 'Consumidor final'}</p>
                <p className="text-xs text-slate-500">{detail.customer?.identification ?? '9999999999999'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Pago</p>
                <p className="mt-1 font-medium">{paymentMethodLabel(detail.paymentMethod)}</p>
                <p className="text-xs text-slate-500">
                  {detail.paymentMethod === 'CASH'
                    ? `Recibido ${formatMoney(detail.cashReceived ?? 0)} · Cambio ${formatMoney(detail.change ?? 0)}`
                    : `Bodega ${detail.warehouse.name}`}
                </p>
              </div>
            </div>

            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Producto</th>
                  <th className="th-base text-right">Cant.</th>
                  <th className="th-base text-right">P. unit.</th>
                  <th className="th-base text-right">IVA</th>
                  <th className="th-base text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {detail.items.map((item) => (
                  <tr key={item.id}>
                    <td className="td-base">
                      <p className="font-medium">{item.productName}</p>
                      <p className="text-xs text-slate-500">{item.sku}</p>
                    </td>
                    <td className="td-base text-right tabular-nums">{item.quantity}</td>
                    <td className="td-base text-right tabular-nums">{formatMoney(item.unitPrice)}</td>
                    <td className="td-base text-right tabular-nums">{formatMoney(item.taxAmount)}</td>
                    <td className="td-base text-right font-medium tabular-nums">{formatMoney(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <div className="ml-auto max-w-xs space-y-1 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(detail.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>IVA</span>
                <span className="tabular-nums">{formatMoney(detail.tax)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Descuento</span>
                <span className="tabular-nums">-{formatMoney(detail.discount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold dark:border-slate-700">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(detail.total)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toVoid)}
        onClose={() => setToVoid(null)}
        onConfirm={() => void confirmVoid()}
        title="Anular venta"
        message={`La venta ${toVoid?.number ?? ''} por ${formatMoney(toVoid?.total ?? 0)} se marcará como anulada y el stock regresará al inventario. Esta acción no se puede deshacer.`}
        confirmLabel="Anular venta"
        loading={voiding}
      />
    </div>
  );
}
