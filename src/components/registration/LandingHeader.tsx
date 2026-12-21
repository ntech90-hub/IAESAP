import { EsapLogo } from '../EsapLogo';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';

interface LandingHeaderProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onOpenAdmin: () => void;
}

const NAV_LINKS = [
  { href: '#prepara', label: 'Prepara tu pregunta' },
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#para-quien', label: 'Para quién es' },
  { href: '#ayuda', label: 'Ayuda' },
];

export function LandingHeader({
  darkMode,
  onToggleTheme,
  onOpenAdmin,
}: LandingHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#D8E0EA] bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0F2038]/95">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-6">
        <EsapLogo
          showVigilada
          derivedName="Consulta del libro de Contratación Estatal"
          size="md"
        />
        <nav aria-label="Menú principal" className="flex items-center gap-4 lg:gap-6">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hidden whitespace-nowrap text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] md:inline dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              {link.label}
            </a>
          ))}
          <span
            className="hidden h-5 w-px bg-[#D8E0EA] md:inline-block dark:bg-slate-700"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={onOpenAdmin}
            className="shrink-0 whitespace-nowrap text-sm font-bold text-[#0F62AC] transition-colors hover:text-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] dark:text-[#69D4FF] dark:hover:text-white"
          >
            Panel administrativo
          </button>
          <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
        </nav>
      </div>
    </header>
  );
}
