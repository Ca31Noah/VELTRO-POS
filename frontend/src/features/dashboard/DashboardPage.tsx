import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  DollarSign,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { DashboardData } from '../../lib/types';
import { formatDateTime, formatMoney, paymentMethodLabel } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, StatCard } from '../../components/ui/card';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Table } from '../../components/ui/table';
import { SalesChart } from './SalesChart';

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardData>('/dashboard'),
  });

  if (isLoading) return <LoadingBlock label="Cargando indicadores…" />;

  if (error || !data) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={AlertTriangle}
          title="No se pudieron cargar los indicadores"
          description={error instanceof Error ? error.message : 'Intente nuevamente.'}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Resumen del negocio"
        description="Actividad comercial, inventario y caja de un vistazo."
        actions={
          <>
            <Button variant="outline" onClick={() => navigate('/cash')}>
              <Wallet className="h-4 w-4" /> Caja
            </Button>
            <Button onClick={() => navigate('/pos')}>
              <ReceiptText className="h-4 w-4" /> Nueva venta
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Ventas de hoy"
          value={formatMoney(data.salesToday.total)}
          hint={`${data.salesToday.count} transacciones`}
          icon={DollarSign}
          tone="brand"
        />
        <StatCard
          label="Ventas del mes"
          value={formatMoney(data.salesMonth.total)}
          hint={`${data.salesMonth.count} transacciones`}
          icon={ReceiptText}
          tone="emerald"
        />
        <StatCard
          label="Productos"
          value={String(data.productsCount)}
          hint="Activos en catálogo"
          icon={Boxes}
          tone="violet"
        />
        <StatCard
          label="Clientes"
          value={String(data.customersCount)}
          hint="Registrados"
          icon={Users}
          tone="amber"
        />
        <StatCard
          label="Stock bajo"
          value={String(data.lowStockCount)}
          hint="Productos por reponer"
          icon={AlertTriangle}
          tone="rose"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Card>
          <CardHeader
            title="Ventas de los últimos 14 días"
            subtitle="Montos cobrados por día (USD)"
            action={<Badge tone="brand">14 días</Badge>}
          />
          <SalesChart data={data.chart} />
        </Card>

        <Card>
          <CardHeader
            title="Caja"
            subtitle="Sesión del usuario actual"
            action={
              <Badge tone={data.cash.open ? 'success' : 'neutral'}>
                {data.cash.open ? 'Abierta' : 'Cerrada'}
              </Badge>
            }
          />
          <div className="space-y-4 p-5">
            {data.cash.open ? (
              <>
                <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-500/10">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    Caja abierta
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                    {formatMoney(data.cash.openingAmount ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700/70 dark:text-emerald-400/70">
                    Desde {formatDateTime(data.cash.openedAt)}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Ya puedes registrar ventas en efectivo y movimientos de caja.
                </p>
              </>
            ) : (
              <>
                <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Sin sesión
                  </p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Abre la caja para cobrar en efectivo y llevar el arqueo del día.
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Las ventas con tarjeta o transferencia no requieren caja abierta.
                </p>
              </>
            )}
            <Button variant="outline" className="w-full" onClick={() => navigate('/cash')}>
              Ir a caja <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Últimas transacciones"
          subtitle="Ventas completadas más recientes"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate('/sales')}>
              Ver todas <ArrowRight className="h-4 w-4" />
            </Button>
          }
        />
        {data.recentSales.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="Todavía no hay ventas"
            description="Las ventas que registres aparecerán aquí."
            action={
              <Button size="sm" onClick={() => navigate('/pos')}>
                Registrar la primera venta
              </Button>
            }
          />
        ) : (
          <Table>
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="th-base">Comprobante</th>
                <th className="th-base">Cliente</th>
                <th className="th-base hidden md:table-cell">Vendedor</th>
                <th className="th-base">Pago</th>
                <th className="th-base hidden lg:table-cell">Fecha</th>
                <th className="th-base text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentSales.map((sale) => (
                <tr
                  key={sale.id}
                  className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  onClick={() => navigate('/sales')}
                >
                  <td className="td-base font-semibold text-slate-900 dark:text-white">
                    {sale.number}
                  </td>
                  <td className="td-base">{sale.customer}</td>
                  <td className="td-base hidden md:table-cell">{sale.seller}</td>
                  <td className="td-base">
                    <Badge tone="info">{paymentMethodLabel(sale.paymentMethod)}</Badge>
                  </td>
                  <td className="td-base hidden lg:table-cell">{formatDateTime(sale.createdAt)}</td>
                  <td className="td-base text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(sale.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
