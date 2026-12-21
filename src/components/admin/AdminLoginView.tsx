import type { FormEvent } from 'react';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { EsapLogo } from '../EsapLogo';
import { StatusBanner } from '../ui/StatusBanner';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';

interface AdminLoginViewProps {
  darkMode: boolean;
  email: string;
  password: string;
  loginError: string | null;
  loggingIn: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  onToggleTheme: () => void;
  onBack: () => void;
}

export function AdminLoginView({
  darkMode,
  email,
  password,
  loginError,
  loggingIn,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onToggleTheme,
  onBack,
}: AdminLoginViewProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
      <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6">
          <div className="min-w-0 shrink">
            <EsapLogo showVigilada derivedName="Administración" size="sm" />
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EA] px-2.5 py-1.5 text-xs font-semibold text-[#002E6D] hover:bg-slate-50 sm:px-3 sm:text-sm dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Volver</span>
            </button>
            <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full flex-1 max-w-md items-center px-4 py-8 sm:px-6 sm:py-12">
        <section className="w-full rounded-lg border border-[#D8E0EA] bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#0F2038]">
          <h1 className="text-xl font-bold text-[#002E6D] dark:text-white">
            Acceso administrativo
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Ingresa con tu cuenta de administrador para gestionar documentos, workspaces y
            auditoría.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-semibold">
                Correo electrónico
              </label>
              <input
                id="admin-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="admin@entidad.gov.co"
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-base text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-semibold">
                Contraseña
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-base text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {loginError && <StatusBanner kind="error" text={loginError} />}

            <button
              type="submit"
              disabled={loggingIn}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
            >
              {loggingIn && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {loggingIn ? 'Verificando...' : 'Ingresar al panel'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
