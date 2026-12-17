import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Pencil, Plus, Search, ToggleLeft, ToggleRight } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { Category, Paginated, Product } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { formatMoney } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Input, Select } from '../../components/ui/field';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';
import { ProductFormModal } from './ProductFormModal';

const PAGE_SIZE = 10;

export function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Product | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
  });

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (search) params.set('search', search);
  if (categoryId) params.set('categoryId', categoryId);
  if (active) params.set('active', active);

  const { data, isLoading, error } = useQuery({
    queryKey: ['products', { page, search, categoryId, active }],
    queryFn: () => api.get<Paginated<Product>>(`/products?${params.toString()}`),
  });

  function onSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setModalOpen(true);
  }

  async function reactivate(product: Product) {
    setActionError(null);
    try {
      await api.patch(`/products/${product.id}`, { active: true });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'No se pudo reactivar');
    }
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    setActionError(null);
    try {
      await api.delete(`/products/${toDeactivate.id}`);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setToDeactivate(null);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'No se pudo desactivar');
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Productos"
        description="Catálogo de artículos, precios e impuestos."
        actions={
          isAdmin ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Nuevo producto
            </Button>
          ) : undefined
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 md:flex-row md:items-center">
          <form onSubmit={onSearch} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Buscar por nombre, SKU o código de barras…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
          <div className="flex gap-2">
            <Select
              className="w-full md:w-44"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-full md:w-36"
              value={active}
              onChange={(event) => {
                setActive(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </Select>
          </div>
        </div>

        {actionError && (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
            {actionError}
          </div>
        )}

        {isLoading ? (
          <LoadingBlock label="Cargando productos…" />
        ) : error ? (
          <EmptyState
            icon={Package}
            title="No se pudo cargar el catálogo"
            description={error instanceof Error ? error.message : undefined}
          />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Sin productos"
            description="Crea tu primer producto para empezar a vender."
            action={isAdmin ? <Button size="sm" onClick={openCreate}>Nuevo producto</Button> : undefined}
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Producto</th>
                  <th className="th-base hidden md:table-cell">Categoría</th>
                  <th className="th-base text-right">Precio</th>
                  <th className="th-base text-right">Stock</th>
                  <th className="th-base hidden sm:table-cell">IVA</th>
                  <th className="th-base">Estado</th>
                  {isAdmin && <th className="th-base text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((product) => (
                  <tr key={product.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="td-base">
                      <p className="font-semibold text-slate-900 dark:text-white">{product.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {product.sku}
                        {product.barcode ? ` · ${product.barcode}` : ''}
                      </p>
                    </td>
                    <td className="td-base hidden md:table-cell">
                      {product.category?.name ?? '—'}
                    </td>
                    <td className="td-base text-right font-medium tabular-nums">
                      {formatMoney(product.salePrice)}
                    </td>
                    <td className="td-base text-right">
                      <span
                        className={
                          product.stock <= product.minStock
                            ? 'font-semibold text-rose-600 dark:text-rose-400'
                            : 'tabular-nums'
                        }
                      >
                        {product.stock}
                      </span>
                    </td>
                    <td className="td-base hidden sm:table-cell">{product.taxRate}%</td>
                    <td className="td-base">
                      <Badge tone={product.active ? 'success' : 'neutral'}>
                        {product.active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="td-base">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => openEdit(product)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {product.active ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Desactivar"
                              onClick={() => setToDeactivate(product)}
                            >
                              <ToggleRight className="h-4 w-4 text-rose-500" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Reactivar"
                              onClick={() => void reactivate(product)}
                            >
                              <ToggleLeft className="h-4 w-4 text-emerald-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
            {data.meta.totalPages > 1 && (
              <Pagination meta={data.meta} onPageChange={setPage} />
            )}
          </>
        )}
      </Card>

      <ProductFormModal
        open={modalOpen}
        product={editing}
        categories={categories}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(toDeactivate)}
        onClose={() => setToDeactivate(null)}
        onConfirm={() => void confirmDeactivate()}
        title="Desactivar producto"
        message={`"${toDeactivate?.name ?? ''}" quedará inactivo y no aparecerá en el punto de venta. No se borra del histórico de ventas ni del kardex.`}
        confirmLabel="Desactivar"
        loading={deactivating}
      />
    </div>
  );
}
