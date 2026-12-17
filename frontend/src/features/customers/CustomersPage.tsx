import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Search, ToggleLeft, ToggleRight, Users } from 'lucide-react';
import { IDENTIFICATION_TYPE_LABELS, IdentificationType } from '@veltro/shared';
import { api, ApiError } from '../../lib/api';
import type { Customer, Paginated } from '../../lib/types';
import { formatDate, formatMoney } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Field, Input, Select } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';

const PAGE_SIZE = 10;

interface CustomerForm {
  id: string | null;
  identificationType: string;
  identification: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  active: boolean;
}

const emptyForm: CustomerForm = {
  id: null,
  identificationType: IdentificationType.CONSUMIDOR_FINAL,
  identification: '',
  name: '',
  email: '',
  phone: '',
  address: '',
  active: true,
};

export function CustomersPage() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<CustomerForm | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Customer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['customers', { page, search }],
    queryFn: () =>
      api.get<Paginated<Customer>>(
        `/customers?page=${page}&pageSize=${PAGE_SIZE}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const { data: detail } = useQuery({
    queryKey: ['customer', detailId],
    queryFn: () => api.get<Customer>(`/customers/${detailId}`),
    enabled: Boolean(detailId),
  });

  useEffect(() => {
    if (form) setError(null);
  }, [form]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        identificationType: form.identificationType,
        identification: form.identification.trim() || undefined,
        name: form.name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        active: form.active,
      };
      if (form.id) await api.patch(`/customers/${form.id}`, payload);
      else await api.post('/customers', payload);
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setForm(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el cliente');
    } finally {
      setSaving(false);
    }
  }

  async function reactivate(customer: Customer) {
    await api.patch(`/customers/${customer.id}`, { active: true });
    await queryClient.invalidateQueries({ queryKey: ['customers'] });
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      await api.delete(`/customers/${toDeactivate.id}`);
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      setToDeactivate(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo desactivar');
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clientes"
        description="Consumidores finales y contribuyentes con historial de compras."
        actions={
          <Button onClick={() => setForm(emptyForm)}>
            <Plus className="h-4 w-4" /> Nuevo cliente
          </Button>
        }
      />

      <Card>
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <form
            className="flex gap-2"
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
                placeholder="Buscar por nombre, identificación o correo…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
        </div>

        {error && (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
            {error}
          </div>
        )}

        {isLoading ? (
          <LoadingBlock label="Cargando clientes…" />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Sin clientes"
            description="Registra clientes para asociar ventas e historial."
            action={<Button size="sm" onClick={() => setForm(emptyForm)}>Nuevo cliente</Button>}
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Cliente</th>
                  <th className="th-base hidden md:table-cell">Identificación</th>
                  <th className="th-base hidden lg:table-cell">Contacto</th>
                  <th className="th-base">Estado</th>
                  <th className="th-base text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((customer) => (
                  <tr key={customer.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="td-base">
                      <p className="font-semibold text-slate-900 dark:text-white">{customer.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {customer.email ?? 'Sin correo'}
                      </p>
                    </td>
                    <td className="td-base hidden md:table-cell">
                      <p className="font-mono text-xs">{customer.identification}</p>
                      <p className="text-[11px] text-slate-500">
                        {IDENTIFICATION_TYPE_LABELS[customer.identificationType as IdentificationType] ??
                          customer.identificationType}
                      </p>
                    </td>
                    <td className="td-base hidden lg:table-cell">
                      {customer.phone ?? '—'}
                      <p className="max-w-48 truncate text-[11px] text-slate-500">
                        {customer.address ?? ''}
                      </p>
                    </td>
                    <td className="td-base">
                      <Badge tone={customer.active ? 'success' : 'neutral'}>
                        {customer.active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>
                    <td className="td-base">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Ver historial"
                          onClick={() => setDetailId(customer.id)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Editar"
                          onClick={() =>
                            setForm({
                              id: customer.id,
                              identificationType: customer.identificationType,
                              identification: customer.identification,
                              name: customer.name,
                              email: customer.email ?? '',
                              phone: customer.phone ?? '',
                              address: customer.address ?? '',
                              active: customer.active,
                            })
                          }
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {customer.active ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Desactivar"
                            onClick={() => setToDeactivate(customer)}
                          >
                            <ToggleRight className="h-4 w-4 text-rose-500" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Reactivar"
                            onClick={() => void reactivate(customer)}
                          >
                            <ToggleLeft className="h-4 w-4 text-emerald-500" />
                          </Button>
                        )}
                      </div>
                    </td>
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

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar cliente' : 'Nuevo cliente'}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="customer-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        {form && (
          <form id="customer-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo de identificación" required>
              <Select
                value={form.identificationType}
                onChange={(event) => setForm({ ...form, identificationType: event.target.value })}
              >
                {Object.entries(IDENTIFICATION_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Identificación"
              hint={
                form.identificationType === IdentificationType.CONSUMIDOR_FINAL
                  ? 'Consumidor final usa 9999999999999 por defecto.'
                  : 'Cédula 10 dígitos · RUC 13 dígitos.'
              }
            >
              <Input
                value={form.identification}
                onChange={(event) => setForm({ ...form, identification: event.target.value })}
                placeholder="0102030405"
              />
            </Field>
            <Field label="Nombre o razón social" required className="sm:col-span-2">
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
                autoFocus
              />
            </Field>
            <Field label="Correo electrónico">
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
            <Field label="Teléfono">
              <Input
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </Field>
            <Field label="Dirección" className="sm:col-span-2">
              <Input
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Cliente activo
            </label>
            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400 sm:col-span-2">
                {error}
              </p>
            )}
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={detail ? `Historial · ${detail.name}` : 'Historial del cliente'}
        description={detail ? `${detail.identification} · ${detail.phone ?? 'sin teléfono'}` : undefined}
        size="lg"
      >
        {!detail ? (
          <LoadingBlock />
        ) : !detail.sales || detail.sales.length === 0 ? (
          <EmptyState title="Sin compras registradas" description="Este cliente aún no tiene ventas." />
        ) : (
          <Table>
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="th-base">Comprobante</th>
                <th className="th-base">Estado</th>
                <th className="th-base hidden sm:table-cell">Fecha</th>
                <th className="th-base text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {detail.sales.map((sale) => (
                <tr key={sale.id}>
                  <td className="td-base font-semibold">{sale.number}</td>
                  <td className="td-base">
                    <Badge tone={sale.status === 'COMPLETED' ? 'success' : 'danger'}>
                      {sale.status === 'COMPLETED' ? 'Completada' : 'Anulada'}
                    </Badge>
                  </td>
                  <td className="td-base hidden sm:table-cell">{formatDate(sale.createdAt)}</td>
                  <td className="td-base text-right font-semibold tabular-nums">
                    {formatMoney(sale.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDeactivate)}
        onClose={() => setToDeactivate(null)}
        onConfirm={() => void confirmDeactivate()}
        title="Desactivar cliente"
        message={`"${toDeactivate?.name ?? ''}" quedará inactivo. Su historial de compras se conserva.`}
        confirmLabel="Desactivar"
        loading={deactivating}
      />
    </div>
  );
}
