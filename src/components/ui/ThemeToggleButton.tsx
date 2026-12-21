import { Moon, Sun } from 'lucide-react';

interface ThemeToggleButtonProps {
  darkMode: boolean;
  onToggle: () => void;
  className?: string;
}

export function ThemeToggleButton({
  darkMode,
  onToggle,
  className = '',
}: ThemeToggleButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      className={`rounded-md p-2 text-[#333333] transition-colors hover:bg-slate-100 hover:text-[#0F62AC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${className}`}
    >
      {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
