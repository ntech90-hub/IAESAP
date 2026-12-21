import { ArrowLeft, LogOut } from 'lucide-react';
import { EsapLogo } from '../EsapLogo';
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
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-6">
        <EsapLogo showVigilada derivedName="Administración" size="md" />
        <div className="flex items-center gap-3">
          <span className="hidden text-right text-xs sm:block">
            <strong className="block text-[#002E6D] dark:text-white">{admin.fullName}</strong>
            <span className="text-slate-500 dark:text-slate-400">{admin.email}</span>
          </span>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EA] px-3 py-1.5 text-xs font-semibold text-[#002E6D] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver
          </button>
          <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}
