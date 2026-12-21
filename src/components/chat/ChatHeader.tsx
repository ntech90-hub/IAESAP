import { Menu, Plus } from 'lucide-react';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';

interface ChatHeaderProps {
  title: string;
  selectedCount: number;
  totalCount: number;
  darkMode: boolean;
  onOpenSidebar: () => void;
  onNewConversation: () => void;
  onToggleTheme: () => void;
}

export function ChatHeader({
  title,
  selectedCount,
  totalCount,
  darkMode,
  onOpenSidebar,
  onNewConversation,
  onToggleTheme,
}: ChatHeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[#D8E0EA] bg-white px-3 sm:gap-4 sm:px-6 dark:border-slate-800 dark:bg-[#0F2038]">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Abrir fuentes e historial"
          className="rounded-md p-2 text-[#333333] hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#002E6D] dark:text-white">{title}</p>
          <p className="truncate text-[11px] font-medium text-[#808080] tabular-nums dark:text-slate-400">
            {selectedCount > 0
              ? `Workspace + ${selectedCount} de ${totalCount} fuentes locales`
              : 'Fuentes del workspace AnythingLLM · locales opcionales'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={onNewConversation}
          title="Nueva conversación"
          aria-label="Nueva conversación"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8E0EA] text-xs font-semibold text-[#002E6D] transition-colors hover:bg-slate-50 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline">Nuevo chat</span>
        </button>
        <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
