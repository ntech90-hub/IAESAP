import { Menu, Plus } from 'lucide-react';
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
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#D8E0EA] bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#0F2038]">
      <div className="flex min-w-0 items-center gap-3">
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
              : 'Fuentes del workspace AnythingLLM · fuentes locales opcionales'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onNewConversation}
          title="Nueva conversación"
          className="hidden rounded-md border border-[#D8E0EA] px-3 py-1.5 text-xs font-semibold text-[#002E6D] transition-colors hover:bg-slate-50 sm:inline-flex sm:items-center sm:gap-1.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuevo chat
        </button>
        <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
