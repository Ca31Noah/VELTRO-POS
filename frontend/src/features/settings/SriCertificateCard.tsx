import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileKey2, ShieldCheck, ShieldX, Upload } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { SriStatusInfo } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { Field, Input } from '../../components/ui/field';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function SriCertificateCard() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const { data } = useQuery({
    queryKey: ['sri-status'],
    queryFn: () => api.get<SriStatusInfo>('/sri/status'),
  });

  async function upload() {
    const file = inputRef.current?.files?.[0];
    if (!file) {
      setMessage({ tone: 'error', text: 'Seleccione el archivo .p12 de su firma electrónica.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const p12Base64 = await fileToBase64(file);
      await api.post('/sri/certificate', { p12Base64, password });
      await queryClient.invalidateQueries({ queryKey: ['sri-status'] });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      if (inputRef.current) inputRef.current.value = '';
      setPassword('');
      setMessage({ tone: 'ok', text: 'Certificado cargado y cifrado correctamente.' });
    } catch (error) {
      setMessage({
        tone: 'error',
        text: error instanceof ApiError ? error.message : 'No se pudo cargar el certificado',
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    try {
      await api.delete('/sri/certificate');
      await queryClient.invalidateQueries({ queryKey: ['sri-status'] });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      setMessage({ tone: 'ok', text: 'Certificado eliminado.' });
    } catch (error) {
      setMessage({
        tone: 'error',
        text: error instanceof ApiError ? error.message : 'No se pudo eliminar el certificado',
      });
    } finally {
      setBusy(false);
    }
  }

  const certificate = data?.certificate;

  return (
    <Card>
      <CardHeader
        title="Firma electrónica (SRI)"
        subtitle="Certificado .p12 usado para firmar los comprobantes electrónicos."
      />
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
          <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            {certificate?.configured ? (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            ) : (
              <ShieldX className="h-4 w-4 text-amber-500" />
            )}
            {certificate?.configured ? 'Certificado configurado' : 'Sin certificado'}
          </span>
          <Badge tone={certificate?.configured ? 'success' : 'warning'}>
            {certificate?.configured ? 'Listo para firmar' : 'Pendiente'}
          </Badge>
        </div>

        {certificate?.configured && (
          <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <p className="break-all">{certificate.subject}</p>
            {certificate.expiresAt && (
              <p>Vence: {formatDateTime(certificate.expiresAt)}</p>
            )}
          </div>
        )}

        <Field label="Archivo .p12" hint="La contraseña se usa solo para leerlo; no se almacena.">
          <Input ref={inputRef} type="file" accept=".p12,.pfx,application/x-pkcs12" />
        </Field>
        <Field label="Contraseña del certificado">
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={upload} loading={busy}>
            <Upload className="h-4 w-4" /> Cargar certificado
          </Button>
          {certificate?.configured && (
            <Button type="button" variant="ghost" onClick={remove} disabled={busy}>
              Quitar certificado
            </Button>
          )}
        </div>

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

        <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
          <FileKey2 className="mt-0.5 h-4 w-4 shrink-0" />
          Mientras no cargue su firma, el sistema puede generar y validar el XML, pero no enviarlo al
          SRI.
        </p>
      </div>
    </Card>
  );
}
