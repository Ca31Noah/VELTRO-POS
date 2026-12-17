import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CreditCard, Landmark, Save } from 'lucide-react';
import { api, API_URL, ApiError } from '../../lib/api';
import type { BusinessSettings } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { Field, Input, Select } from '../../components/ui/field';
import { PageHeader } from '../../components/ui/page-header';
import { LoadingBlock } from '../../components/ui/table';
import { SriCertificateCard } from './SriCertificateCard';

interface SettingsForm {
  businessName: string;
  tradeName: string;
  ruc: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  defaultTaxRate: string;
  sriEnvironment: 'TEST' | 'PRODUCTION';
  establishmentCode: string;
  emissionPointCode: string;
  sriAccountingRequired: boolean;
  sriContributorSpecial: string;
}

const emptyForm: SettingsForm = {
  businessName: '',
  tradeName: '',
  ruc: '',
  address: '',
  phone: '',
  email: '',
  logoUrl: '',
  defaultTaxRate: '15',
  sriEnvironment: 'TEST',
  establishmentCode: '001',
  emissionPointCode: '001',
  sriAccountingRequired: false,
  sriContributorSpecial: '',
};

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SettingsForm>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<BusinessSettings>('/settings'),
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      businessName: data.businessName,
      tradeName: data.tradeName ?? '',
      ruc: data.ruc,
      address: data.address,
      phone: data.phone ?? '',
      email: data.email ?? '',
      logoUrl: data.logoUrl ?? '',
      defaultTaxRate: String(data.defaultTaxRate),
      sriEnvironment: data.sriEnvironment,
      establishmentCode: data.establishmentCode,
      emissionPointCode: data.emissionPointCode,
      sriAccountingRequired: data.sriAccountingRequired,
      sriContributorSpecial: data.sriContributorSpecial ?? '',
    });
  }, [data]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.patch('/settings', {
        businessName: form.businessName.trim(),
        tradeName: form.tradeName.trim() || null,
        ruc: form.ruc.trim(),
        address: form.address.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        logoUrl: form.logoUrl.trim() || null,
        defaultTaxRate: Number(form.defaultTaxRate),
        sriEnvironment: form.sriEnvironment,
        establishmentCode: form.establishmentCode.trim(),
        emissionPointCode: form.emissionPointCode.trim(),
        sriAccountingRequired: form.sriAccountingRequired,
        sriContributorSpecial: form.sriContributorSpecial.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar la configuración');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <LoadingBlock label="Cargando configuración…" />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configuración"
        description="Datos del negocio, contacto y parámetros tributarios."
        actions={
          <Button type="submit" form="settings-form" loading={saving}>
            <Save className="h-4 w-4" /> Guardar cambios
          </Button>
        }
      />

      <form id="settings-form" onSubmit={onSubmit} className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Datos del negocio"
            subtitle="Información que aparecerá en comprobantes y reportes."
          />
          <div className="space-y-4 p-5">
            <Field label="Nombre del negocio" required>
              <Input
                value={form.businessName}
                onChange={(event) => setForm({ ...form, businessName: event.target.value })}
                required
              />
            </Field>
            <Field label="Nombre comercial">
              <Input
                value={form.tradeName}
                onChange={(event) => setForm({ ...form, tradeName: event.target.value })}
              />
            </Field>
            <Field label="RUC" hint="13 dígitos del contribuyente.">
              <Input
                value={form.ruc}
                onChange={(event) => setForm({ ...form, ruc: event.target.value })}
                inputMode="numeric"
                maxLength={20}
              />
            </Field>
            <Field label="URL del logotipo" hint="La subida de archivos llegará con el almacenamiento local.">
              <Input
                value={form.logoUrl}
                onChange={(event) => setForm({ ...form, logoUrl: event.target.value })}
                placeholder="https://…"
              />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Contacto y ubicación" subtitle="Datos del establecimiento." />
          <div className="space-y-4 p-5">
            <Field label="Dirección">
              <Input
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </Field>
            <Field label="Teléfono">
              <Input
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </Field>
            <Field label="Correo electrónico">
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Tributación" subtitle="Impuestos por defecto del sistema." />
          <div className="space-y-4 p-5">
            <Field label="IVA por defecto (%)" hint="Se aplica a productos nuevos sin tarifa propia.">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.defaultTaxRate}
                onChange={(event) => setForm({ ...form, defaultTaxRate: event.target.value })}
              />
            </Field>
            <Field label="Moneda">
              <Input value="USD · Dólar estadounidense" disabled />
            </Field>
            <Field label="Ambiente SRI" hint="Pruebas o producción del SRI.">
              <Select
                value={form.sriEnvironment}
                onChange={(event) =>
                  setForm({ ...form, sriEnvironment: event.target.value as 'TEST' | 'PRODUCTION' })
                }
              >
                <option value="TEST">Pruebas</option>
                <option value="PRODUCTION">Producción</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Establecimiento" hint="3 dígitos.">
                <Input
                  value={form.establishmentCode}
                  maxLength={3}
                  inputMode="numeric"
                  onChange={(event) =>
                    setForm({ ...form, establishmentCode: event.target.value })
                  }
                />
              </Field>
              <Field label="Punto de emisión" hint="3 dígitos.">
                <Input
                  value={form.emissionPointCode}
                  maxLength={3}
                  inputMode="numeric"
                  onChange={(event) =>
                    setForm({ ...form, emissionPointCode: event.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="Contribuyente especial" hint="Número de resolución, si aplica.">
              <Input
                value={form.sriContributorSpecial}
                maxLength={13}
                onChange={(event) =>
                  setForm({ ...form, sriContributorSpecial: event.target.value })
                }
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300"
                checked={form.sriAccountingRequired}
                onChange={(event) =>
                  setForm({ ...form, sriAccountingRequired: event.target.checked })
                }
              />
              Obligado a llevar contabilidad
            </label>
          </div>
        </Card>

        <SriCertificateCard />

        <Card>
          <CardHeader title="Estado del sistema" subtitle="Información de esta instalación." />
          <div className="divide-y divide-slate-100 p-5 text-sm dark:divide-slate-800">
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-500 dark:text-slate-400">Versión</span>
              <Badge tone="brand">v0.1.0</Badge>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-500 dark:text-slate-400">API</span>
              <code className="truncate text-xs text-slate-600 dark:text-slate-300">{API_URL}</code>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-500 dark:text-slate-400">Base de datos</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Landmark className="h-3.5 w-3.5" /> PostgreSQL local
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-500 dark:text-slate-400">Moneda</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <CreditCard className="h-3.5 w-3.5" /> USD
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-500 dark:text-slate-400">Última actualización</span>
              <span className="text-xs">{data ? formatDateTime(data.updatedAt) : '—'}</span>
            </div>
          </div>
        </Card>

        {(error || saved) && (
          <div className="xl:col-span-2">
            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
                {error}
              </p>
            )}
            {saved && !error && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
                Configuración guardada correctamente.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end xl:col-span-2">
          <Button type="submit" loading={saving}>
            <Building2 className="h-4 w-4" /> Guardar configuración
          </Button>
        </div>
      </form>
    </div>
  );
}
