import { ArrowLeft, LogOut } from 'lucide-react';
import { EsapLogo } from '../EsapLogo';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import type { AdminProfile } from '../../types';

interface AdminHeaderProps {
  admin: AdminProfile;
  darkMode: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
  onLogout: () => void;
}

export function AdminHeader({
  admin,
  darkMode,
  onToggleTheme,
  onBack,
  onLogout,
}: AdminHeaderProps) {
  return (
    <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6">
        <div className="min-w-0 shrink">
          <EsapLogo showVigilada derivedName="Administración" size="sm" />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <span className="hidden text-right text-xs md:block">
            <strong className="block text-[#002E6D] dark:text-white">{admin.fullName}</strong>
            <span className="text-slate-500 dark:text-slate-400">{admin.email}</span>
          </span>
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8E0EA] text-xs font-semibold text-[#002E6D] hover:bg-slate-50 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Volver</span>
          </button>
          <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
          <button
            type="button"
            onClick={onLogout}
            aria-label="Cerrar sesión"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-xs font-semibold text-red-700 hover:bg-red-50 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
}
