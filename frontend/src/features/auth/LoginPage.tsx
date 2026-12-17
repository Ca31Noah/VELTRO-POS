import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Boxes, ShieldCheck, ShoppingCart } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { ApiError } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { Field, Input } from '../../components/ui/field';

const features = [
  { icon: ShoppingCart, text: 'Punto de venta ágil con código de barras' },
  { icon: Boxes, text: 'Inventario, kardex y alertas de stock' },
  { icon: BarChart3, text: 'Indicadores del negocio en tiempo real' },
  { icon: ShieldCheck, text: 'Datos locales, roles y auditoría' },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate(from ?? '/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 text-lg font-black shadow-lg shadow-brand-900/40">
            V
          </span>
          <div>
            <p className="text-base font-black tracking-tight">
              VELTRO <span className="text-brand-400">POS</span>
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">
              Punto de venta · Ecuador
            </p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-black leading-tight tracking-tight">
            Vender, cobrar y controlar tu negocio,
            <span className="text-brand-400"> sin depender de internet.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Sistema de ventas, inventario, clientes, caja y facturación pensado para comercios
            ecuatorianos que necesitan velocidad en el mostrador.
          </p>
          <ul className="mt-8 space-y-3">
            {features.map((feature) => (
              <li key={feature.text} className="flex items-center gap-3 text-sm text-slate-200">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-brand-300">
                  <feature.icon className="h-4 w-4" />
                </span>
                {feature.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          Moneda USD · IVA configurable · Red local · v0.1.0
        </p>
      </div>

      <div className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-black text-white">
              V
            </span>
            <div>
              <p className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                VELTRO <span className="text-brand-600 dark:text-brand-400">POS</span>
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">
                Punto de venta
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Iniciar sesión
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ingresa con tu usuario del sistema.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Correo electrónico" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="admin@veltro.local"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoFocus
              />
            </Field>
            <Field label="Contraseña" htmlFor="password" required>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Entrar al sistema
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              <p className="font-semibold text-slate-600 dark:text-slate-300">
                Desarrollo · cuentas demo
              </p>
              <p className="mt-1">Admin: admin@veltro.local / Admin123!</p>
              <p>Vendedor: vendedor@veltro.local / Vendedor123!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
