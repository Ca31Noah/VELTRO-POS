import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Boxes, PackageSearch, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api';
import type { LowStockRow, Movement, Paginated, StockRow, Warehouse } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { formatDateTime, movementTypeLabel } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Select } from '../../components/ui/field';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';
import { MovementModal } from './MovementModal';

type Tab = 'stock' | 'movements' | 'low';

const PAGE_SIZE = 10;

function movementTone(type: string): 'success' | 'warning' | 'info' | 'brand' | 'neutral' {
  switch (type) {
    case 'ENTRY':
      return 'success';
    case 'EXIT':
      return 'warning';
    case 'ADJUSTMENT':
      return 'info';
    case 'SALE':
      return 'brand';
    default:
      return 'neutral';
  }
}

export function InventoryPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [warehouseId, setWarehouseId] = useState('');
  const [tab, setTab] = useState<Tab>('stock');
  const [stockPage, setStockPage] = useState(1);
  const [movementPage, setMovementPage] = useState(1);
  const [movementType, setMovementType] = useState('');
  const [movementOpen, setMovementOpen] = useState(false);

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api.get<Warehouse[]>('/inventory/warehouses'),
  });

  const stockParams = new URLSearchParams({ page: String(stockPage), pageSize: String(PAGE_SIZE) });
  if (warehouseId) stockParams.set('warehouseId', warehouseId);

  const { data: stock, isLoading: stockLoading } = useQuery({
    queryKey: ['inventory-stock', { stockPage, warehouseId }],
    queryFn: () => api.get<Paginated<StockRow>>(`/inventory/stock?${stockParams.toString()}`),
    enabled: tab === 'stock',
  });

  const movementParams = new URLSearchParams({
    page: String(movementPage),
    pageSize: String(PAGE_SIZE),
  });
  if (warehouseId) movementParams.set('warehouseId', warehouseId);
  if (movementType) movementParams.set('type', movementType);

  const { data: movements, isLoading: movementsLoading } = useQuery({
    queryKey: ['inventory-movements', { movementPage, warehouseId, movementType }],
    queryFn: () => api.get<Paginated<Movement>>(`/inventory/movements?${movementParams.toString()}`),
    enabled: tab === 'movements',
  });

  const { data: lowStock = [], isLoading: lowLoading } = useQuery({
    queryKey: ['inventory-low'],
    queryFn: () => api.get<LowStockRow[]>('/inventory/low-stock'),
    enabled: tab === 'low',
  });

  const tabs: { id: Tab; label: string; icon: typeof Boxes }[] = [
    { id: 'stock', label: 'Existencias', icon: Boxes },
    { id: 'movements', label: 'Kardex', icon: ArrowDownUp },
    { id: 'low', label: 'Stock bajo', icon: TriangleAlert },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventario"
        description="Existencias por bodega, movimientos y alertas de reposición."
        actions={
          isAdmin ? (
            <Button onClick={() => setMovementOpen(true)}>
              <ArrowDownUp className="h-4 w-4" /> Registrar movimiento
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                tab === item.id
                  ? 'inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'movements' && (
            <Select
              className="w-40"
              value={movementType}
              onChange={(event) => {
                setMovementType(event.target.value);
                setMovementPage(1);
              }}
            >
              <option value="">Todos los tipos</option>
              <option value="ENTRY">Entrada</option>
              <option value="EXIT">Salida</option>
              <option value="ADJUSTMENT">Ajuste</option>
              <option value="SALE">Venta</option>
              <option value="RETURN">Devolución</option>
            </Select>
          )}
          {tab !== 'low' && (
            <Select
              className="w-48"
              value={warehouseId}
              onChange={(event) => {
                setWarehouseId(event.target.value);
                setStockPage(1);
                setMovementPage(1);
              }}
            >
              <option value="">Todas las bodegas</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>

      <Card>
        {tab === 'stock' && (
          stockLoading ? (
            <LoadingBlock label="Cargando existencias…" />
          ) : !stock || stock.data.length === 0 ? (
            <EmptyState icon={Boxes} title="Sin existencias registradas" description="Registra una entrada de inventario para empezar." />
          ) : (
            <>
              <Table>
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="th-base">Producto</th>
                    <th className="th-base hidden md:table-cell">Categoría</th>
                    <th className="th-base">Bodega</th>
                    <th className="th-base text-right">Existencia</th>
                    <th className="th-base text-right">Mínimo</th>
                    <th className="th-base">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {stock.data.map((row) => (
                    <tr key={row.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="td-base">
                        <p className="font-semibold text-slate-900 dark:text-white">{row.product.name}</p>
                        <p className="text-xs text-slate-500">{row.product.sku}</p>
                      </td>
                      <td className="td-base hidden md:table-cell">{row.product.category?.name ?? '—'}</td>
                      <td className="td-base">{row.warehouse.name}</td>
                      <td className="td-base text-right font-semibold tabular-nums">{row.quantity}</td>
                      <td className="td-base text-right tabular-nums">{row.product.minStock}</td>
                      <td className="td-base">
                        {row.lowStock ? <Badge tone="warning">Reponer</Badge> : <Badge tone="success">Disponible</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination meta={stock.meta} onPageChange={setStockPage} />
            </>
          )
        )}

        {tab === 'movements' && (
          movementsLoading ? (
            <LoadingBlock label="Cargando kardex…" />
          ) : !movements || movements.data.length === 0 ? (
            <EmptyState icon={ArrowDownUp} title="Sin movimientos" description="Las entradas, salidas, ajustes y ventas aparecerán aquí." />
          ) : (
            <>
              <Table>
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="th-base">Fecha</th>
                    <th className="th-base">Producto</th>
                    <th className="th-base">Tipo</th>
                    <th className="th-base text-right">Cantidad</th>
                    <th className="th-base text-right">Stock</th>
                    <th className="th-base hidden lg:table-cell">Usuario</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {movements.data.map((movement) => (
                    <tr key={movement.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="td-base whitespace-nowrap">{formatDateTime(movement.createdAt)}</td>
                      <td className="td-base">
                        <p className="font-medium text-slate-900 dark:text-white">{movement.product.name}</p>
                        <p className="text-xs text-slate-500">{movement.product.sku}</p>
                      </td>
                      <td className="td-base">
                        <Badge tone={movementTone(movement.type)}>{movementTypeLabel(movement.type)}</Badge>
                      </td>
                      <td className="td-base text-right tabular-nums">
                        {movement.newStock - movement.previousStock > 0 ? '+' : ''}
                        {movement.newStock - movement.previousStock}
                      </td>
                      <td className="td-base text-right tabular-nums">
                        {movement.previousStock} → <span className="font-semibold">{movement.newStock}</span>
                      </td>
                      <td className="td-base hidden lg:table-cell">{movement.user?.name ?? 'Sistema'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination meta={movements.meta} onPageChange={setMovementPage} />
            </>
          )
        )}

        {tab === 'low' && (
          lowLoading ? (
            <LoadingBlock label="Buscando productos por reponer…" />
          ) : lowStock.length === 0 ? (
            <EmptyState icon={PackageSearch} title="Todo en orden" description="Ningún producto está por debajo de su stock mínimo." />
          ) : (
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Producto</th>
                  <th className="th-base">SKU</th>
                  <th className="th-base text-right">Stock</th>
                  <th className="th-base text-right">Mínimo</th>
                  <th className="th-base text-right">Faltan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lowStock.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="td-base font-medium text-slate-900 dark:text-white">{row.name}</td>
                    <td className="td-base font-mono text-xs">{row.sku}</td>
                    <td className="td-base text-right tabular-nums text-amber-600 dark:text-amber-400">{row.stock}</td>
                    <td className="td-base text-right tabular-nums">{row.minStock}</td>
                    <td className="td-base text-right font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {row.deficit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        )}
      </Card>

      <MovementModal open={movementOpen} warehouses={warehouses} onClose={() => setMovementOpen(false)} />
    </div>
  );
}
