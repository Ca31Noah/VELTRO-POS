import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { ROLE_LABELS } from '@veltro/shared';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { navigation } from './navigation';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/** Barra de navegación superior: secciones agrupadas y menú desplegable en móvil. */
export function Topbar() {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const location = useLocation();
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpenSection(null);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!openSection) return;
    function onPointerDown(event: MouseEvent) {
      if (!navRef.current?.contains(event.target as Node)) setOpenSection(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenSection(null);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openSection]);

  const visibleSections = navigation
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.adminOnly || user?.role === 'ADMIN'),
    }))
    .filter((section) => section.items.length > 0);

  const activeSection = visibleSections.find((section) =>
    section.items.some(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
    ),
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
      <div ref={navRef} className="flex h-14 items-center gap-2 px-3 sm:px-5">
        <Link to="/dashboard" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-black text-white shadow-sm shadow-brand-600/30">
            V
          </span>
          <span className="hidden text-sm font-black tracking-tight text-slate-900 dark:text-white sm:block">
            VELTRO <span className="text-brand-600 dark:text-brand-400">POS</span>
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen((current) => !current)}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
          aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navegación principal">
          {visibleSections.map((section) => {
            const active = activeSection?.title === section.title;
            const open = openSection === section.title;
            return (
              <div key={section.title} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenSection(open ? null : section.title)}
                  aria-expanded={open}
                  className={cn(
                    'flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition',
                    active
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
                  )}
                >
                  {section.title}
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
                  />
                </button>

                {open && (
                  <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    {section.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition',
                            isActive
                              ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
                          )
                        }
                      >
                        <item.icon className="h-4 w-4" />
                        {item.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <span className="hidden text-xs text-slate-400 xl:block">
            {new Date().toLocaleDateString('es-EC', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </span>

          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          {user && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 py-1 pl-1 pr-2 dark:border-slate-700">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-[11px] font-bold text-white">
                {initials(user.name)}
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-32 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {user.name}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Cerrar sesión"
            className={cn(
              'rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600',
              'dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400',
            )}
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="max-h-[70vh] overflow-y-auto border-t border-slate-100 px-3 py-3 dark:border-slate-800 lg:hidden"
          aria-label="Navegación móvil"
        >
          {visibleSections.map((section) => (
            <div key={section.title} className="mb-3">
              <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                {section.title}
              </p>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                {section.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition',
                        isActive
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      )}
    </header>
  );
}
