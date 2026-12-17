import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, ToggleLeft, ToggleRight, UserCog } from 'lucide-react';
import { ROLE_LABELS, Role } from '@veltro/shared';
import { api, ApiError } from '../../lib/api';
import type { Paginated, User } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Field, Input, Select } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';

const PAGE_SIZE = 10;

interface UserForm {
  id: string | null;
  name: string;
  email: string;
  password: string;
  role: Role;
  active: boolean;
}

const emptyForm: UserForm = {
  id: null,
  name: '',
  email: '',
  password: '',
  role: Role.SELLER,
  active: true,
};

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<UserForm | null>(null);
  const [toDeactivate, setToDeactivate] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['users', { page, search }],
    queryFn: () =>
      api.get<Paginated<User>>(
        `/users?page=${page}&pageSize=${PAGE_SIZE}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  useEffect(() => {
    if (form) setError(null);
  }, [form]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (!form.id && form.password.trim().length < 8) {
      setError('La contraseña inicial debe tener al menos 8 caracteres.');
      return;
    }
    if (form.password.trim() && form.password.trim().length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        role: form.role,
        active: form.active,
      };
      if (form.password.trim()) payload.password = form.password;

      if (form.id) await api.patch(`/users/${form.id}`, payload);
      else await api.post('/users', payload);

      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setForm(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el usuario');
    } finally {
      setSaving(false);
    }
  }

  async function reactivate(user: User) {
    await api.patch(`/users/${user.id}`, { active: true });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      await api.delete(`/users/${toDeactivate.id}`);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setToDeactivate(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo desactivar el usuario');
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usuarios"
        description="Cuentas, roles y acceso al sistema."
        actions={
          <Button onClick={() => setForm(emptyForm)}>
            <Plus className="h-4 w-4" /> Nuevo usuario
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
                placeholder="Buscar por nombre o correo…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
        </div>

        {error && !form && (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
            {error}
          </div>
        )}

        {isLoading ? (
          <LoadingBlock label="Cargando usuarios…" />
        ) : !data || data.data.length === 0 ? (
          <EmptyState icon={UserCog} title="Sin usuarios" description="Crea la primera cuenta del sistema." />
        ) : (
          <>
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Usuario</th>
                  <th className="th-base">Rol</th>
                  <th className="th-base">Estado</th>
                  <th className="th-base hidden md:table-cell">Creado</th>
                  <th className="th-base text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((row) => {
                  const isSelf = row.id === currentUser?.id;
                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="td-base">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900 dark:text-white">{row.name}</p>
                          {isSelf && <Badge tone="brand">Tú</Badge>}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{row.email}</p>
                      </td>
                      <td className="td-base">
                        <Badge tone={row.role === 'ADMIN' ? 'brand' : 'neutral'}>
                          {ROLE_LABELS[row.role]}
                        </Badge>
                      </td>
                      <td className="td-base">
                        <Badge tone={row.active ? 'success' : 'neutral'}>
                          {row.active ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </td>
                      <td className="td-base hidden md:table-cell">{formatDate(row.createdAt)}</td>
                      <td className="td-base">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Editar"
                            onClick={() =>
                              setForm({
                                id: row.id,
                                name: row.name,
                                email: row.email,
                                password: '',
                                role: row.role,
                                active: row.active,
                              })
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {row.active ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Desactivar"
                              disabled={isSelf}
                              title={isSelf ? 'No puedes desactivar tu propio usuario' : undefined}
                              onClick={() => setToDeactivate(row)}
                            >
                              <ToggleRight className="h-4 w-4 text-rose-500" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Reactivar"
                              onClick={() => void reactivate(row)}
                            >
                              <ToggleLeft className="h-4 w-4 text-emerald-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar usuario' : 'Nuevo usuario'}
        description={form?.id ? 'Deja la contraseña vacía para conservarla.' : 'La contraseña debe tener al menos 8 caracteres.'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="user-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        {form && (
          <form id="user-form" onSubmit={onSubmit} className="space-y-4">
            <Field label="Nombre" required>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
                autoFocus
              />
            </Field>
            <Field label="Correo electrónico" required>
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                required
              />
            </Field>
            <Field label="Rol" required>
              <Select
                value={form.role}
                onChange={(event) => setForm({ ...form, role: event.target.value as Role })}
              >
                <option value={Role.ADMIN}>Administrador</option>
                <option value={Role.SELLER}>Vendedor</option>
              </Select>
            </Field>
            <Field
              label={form.id ? 'Nueva contraseña' : 'Contraseña'}
              required={!form.id}
              hint={form.id ? 'Opcional: solo si deseas cambiarla.' : undefined}
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required={!form.id}
                minLength={8}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
                disabled={form.id === currentUser?.id}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Usuario activo
            </label>
            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
                {error}
              </p>
            )}
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDeactivate)}
        onClose={() => setToDeactivate(null)}
        onConfirm={() => void confirmDeactivate()}
        title="Desactivar usuario"
        message={`"${toDeactivate?.name ?? ''}" no podrá iniciar sesión hasta que se reactive. Sus ventas y movimientos se conservan.`}
        confirmLabel="Desactivar"
        loading={deactivating}
      />
    </div>
  );
}
