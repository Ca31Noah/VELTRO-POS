import { useState, type FormEvent } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import { isValidIdentification } from '@veltro/shared';
import { api, ApiError } from '../../lib/api';
import type { Customer } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { Input, Select } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';

interface CustomerPickerProps {
  customer: Customer | null;
  onChange: (customer: Customer | null) => void;
}

interface RegisterForm {
  name: string;
  address: string;
  phone: string;
  email: string;
}

const EMPTY_FORM: RegisterForm = { name: '', address: '', phone: '', email: '' };

/**
 * Identificación del comprador para factura electrónica: busca la cédula/RUC
 * en la base local y permite registrar el cliente sin salir del POS.
 */
export function CustomerPicker({ customer, onChange }: CustomerPickerProps) {
  const [identificationType, setIdentificationType] = useState<'CEDULA' | 'RUC'>('CEDULA');
  const [identification, setIdentification] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerForm, setRegisterForm] = useState<RegisterForm>(EMPTY_FORM);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const maxLength = identificationType === 'CEDULA' ? 10 : 13;

  function clearCustomer() {
    onChange(null);
    setIdentification('');
    setError(null);
    setNotFound(false);
  }

  async function lookup(event: FormEvent) {
    event.preventDefault();
    const value = identification.trim();
    setError(null);
    setNotFound(false);

    if (!isValidIdentification(identificationType, value)) {
      setError(
        identificationType === 'CEDULA'
          ? 'Cédula inválida: revisa los 10 dígitos y el dígito verificador.'
          : 'RUC inválido: revisa los 13 dígitos y el dígito verificador.',
      );
      return;
    }

    setSearching(true);
    try {
      const found = await api.get<Customer>(
        `/customers/identification/${encodeURIComponent(value)}`,
      );
      onChange(found);
    } catch (err) {
      onChange(null);
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof ApiError ? err.message : 'No se pudo buscar el cliente.');
      }
    } finally {
      setSearching(false);
    }
  }

  function openRegister() {
    setRegisterForm(EMPTY_FORM);
    setRegisterError(null);
    setRegisterOpen(true);
  }

  async function register() {
    setRegisterError(null);
    if (registerForm.name.trim().length < 2) {
      setRegisterError('Ingresa el nombre o razón social del cliente.');
      return;
    }
    const email = registerForm.email.trim();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setRegisterError('El correo electrónico no es válido.');
      return;
    }

    setSaving(true);
    try {
      const created = await api.post<Customer>('/customers', {
        identificationType,
        identification: identification.trim(),
        name: registerForm.name.trim(),
        address: registerForm.address.trim() || undefined,
        phone: registerForm.phone.trim() || undefined,
        email: email || undefined,
      });
      onChange(created);
      setRegisterOpen(false);
      setNotFound(false);
    } catch (err) {
      setRegisterError(
        err instanceof ApiError ? err.message : 'No se pudo registrar el cliente.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      {customer ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-emerald-900 dark:text-emerald-300">
                {customer.name}
              </p>
              <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                {customer.identificationType === 'RUC' ? 'RUC' : 'Cédula'}{' '}
                {customer.identification}
              </p>
            </div>
            <button
              type="button"
              onClick={clearCustomer}
              className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
              aria-label="Quitar cliente"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={lookup} className="space-y-2">
          <div className="flex gap-1.5">
            <Select
              className="w-24 shrink-0"
              value={identificationType}
              onChange={(event) => {
                setIdentificationType(event.target.value as 'CEDULA' | 'RUC');
                setIdentification('');
                setError(null);
                setNotFound(false);
              }}
            >
              <option value="CEDULA">Cédula</option>
              <option value="RUC">RUC</option>
            </Select>
            <Input
              placeholder={identificationType === 'CEDULA' ? '10 dígitos' : '13 dígitos'}
              value={identification}
              inputMode="numeric"
              maxLength={maxLength}
              onChange={(event) => {
                setIdentification(event.target.value.replace(/\D/g, ''));
                setError(null);
                setNotFound(false);
              }}
            />
            <Button type="submit" variant="outline" loading={searching} aria-label="Buscar cliente">
              <Search className="h-4 w-4" />
            </Button>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
          )}

          {notFound && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-500/20 dark:bg-amber-500/10">
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                El cliente no está registrado en Veltro.
              </p>
              <Button type="button" size="sm" className="mt-1.5" onClick={openRegister}>
                <UserPlus className="h-3.5 w-3.5" /> Registrar nuevo cliente
              </Button>
            </div>
          )}
        </form>
      )}

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Registrar nuevo cliente"
        description={`${identificationType === 'CEDULA' ? 'Cédula' : 'RUC'} ${identification}`}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setRegisterOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button loading={saving} onClick={() => void register()}>
              Guardar cliente
            </Button>
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void register();
          }}
          className="space-y-3"
        >
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Nombres y apellidos o razón social *
            <Input
              className="mt-1"
              value={registerForm.name}
              onChange={(event) =>
                setRegisterForm((current) => ({ ...current, name: event.target.value }))
              }
              autoFocus
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Dirección
              <Input
                className="mt-1"
                value={registerForm.address}
                onChange={(event) =>
                  setRegisterForm((current) => ({ ...current, address: event.target.value }))
                }
              />
            </label>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Teléfono
              <Input
                className="mt-1"
                value={registerForm.phone}
                onChange={(event) =>
                  setRegisterForm((current) => ({ ...current, phone: event.target.value }))
                }
              />
            </label>
          </div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Correo electrónico
            <Input
              className="mt-1"
              type="email"
              value={registerForm.email}
              onChange={(event) =>
                setRegisterForm((current) => ({ ...current, email: event.target.value }))
              }
            />
          </label>
          {registerError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {registerError}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
