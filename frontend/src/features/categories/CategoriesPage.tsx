import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tags, ToggleLeft, ToggleRight } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { Category } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Field, Input } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Table } from '../../components/ui/table';

interface CategoryForm {
  id: string | null;
  name: string;
  description: string;
  active: boolean;
}

const emptyForm: CategoryForm = { id: null, name: '', description: '', active: true };

export function CategoriesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [form, setForm] = useState<CategoryForm | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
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
        name: form.name.trim(),
        description: form.description.trim() || null,
        active: form.active,
      };
      if (form.id) await api.patch(`/categories/${form.id}`, payload);
      else await api.post('/categories', payload);
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      setForm(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar la categoría');
    } finally {
      setSaving(false);
    }
  }

  async function reactivate(category: Category) {
    await api.patch(`/categories/${category.id}`, { active: true });
    await queryClient.invalidateQueries({ queryKey: ['categories'] });
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      await api.delete(`/categories/${toDeactivate.id}`);
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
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
        title="Categorías"
        description="Agrupa el catálogo por tipo de producto."
        actions={
          isAdmin ? (
            <Button onClick={() => setForm(emptyForm)}>
              <Plus className="h-4 w-4" /> Nueva categoría
            </Button>
          ) : undefined
        }
      />

      <Card>
        {isLoading ? (
          <LoadingBlock label="Cargando categorías…" />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="Sin categorías"
            description="Crea categorías para organizar tus productos."
            action={
              isAdmin ? (
                <Button size="sm" onClick={() => setForm(emptyForm)}>
                  Nueva categoría
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="th-base">Categoría</th>
                <th className="th-base hidden sm:table-cell">Descripción</th>
                <th className="th-base text-right">Productos</th>
                <th className="th-base">Estado</th>
                {isAdmin && <th className="th-base text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((category) => (
                <tr key={category.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="td-base font-semibold text-slate-900 dark:text-white">{category.name}</td>
                  <td className="td-base hidden sm:table-cell">{category.description ?? '—'}</td>
                  <td className="td-base text-right tabular-nums">{category._count?.products ?? 0}</td>
                  <td className="td-base">
                    <Badge tone={category.active ? 'success' : 'neutral'}>
                      {category.active ? 'Activa' : 'Inactiva'}
                    </Badge>
                  </td>
                  {isAdmin && (
                    <td className="td-base">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Editar"
                          onClick={() =>
                            setForm({
                              id: category.id,
                              name: category.name,
                              description: category.description ?? '',
                              active: category.active,
                            })
                          }
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {category.active ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Desactivar"
                            onClick={() => setToDeactivate(category)}
                          >
                            <ToggleRight className="h-4 w-4 text-rose-500" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Reactivar"
                            onClick={() => void reactivate(category)}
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
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar categoría' : 'Nueva categoría'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="category-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        {form && (
          <form id="category-form" onSubmit={onSubmit} className="space-y-4">
            <Field label="Nombre" required>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
                autoFocus
              />
            </Field>
            <Field label="Descripción">
              <Input
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Categoría activa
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
        title="Desactivar categoría"
        message={`"${toDeactivate?.name ?? ''}" quedará inactiva. Los productos que la usan se conservan.`}
        confirmLabel="Desactivar"
        loading={deactivating}
      />
    </div>
  );
}
