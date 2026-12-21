import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { EsapLogo } from '../EsapLogo';
import { PWAInstallButton } from '../ui/PWAInstallButton';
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
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[#D8E0EA] bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0F2038]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6">
        <div className="min-w-0 shrink">
          <EsapLogo
            showVigilada
            derivedName="Consulta Contratación Estatal"
            size="sm"
          />
        </div>

        <nav aria-label="Menú principal" className="flex shrink-0 items-center gap-2 sm:gap-4 lg:gap-6">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hidden whitespace-nowrap text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] lg:inline dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              {link.label}
            </a>
          ))}
          <span
            className="hidden h-5 w-px bg-[#D8E0EA] lg:inline-block dark:bg-slate-700"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hidden shrink-0 whitespace-nowrap text-sm font-bold text-[#0F62AC] transition-colors hover:text-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] sm:inline dark:text-[#69D4FF] dark:hover:text-white"
          >
            Panel administrativo
          </button>
          <PWAInstallButton compact />
          <ThemeToggleButton darkMode={darkMode} onToggle={onToggleTheme} />
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#333333] hover:bg-slate-100 lg:hidden dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>
      </div>

      {menuOpen && (
        <div className="border-t border-[#D8E0EA] bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-[#0F2038]">
          <div className="mx-auto flex max-w-6xl flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-semibold text-[#333333] hover:bg-slate-100 hover:text-[#0F62AC] dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-[#69D4FF]"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenAdmin();
              }}
              className="mt-1 rounded-md border border-[#0F62AC]/25 bg-[#0F62AC]/5 px-3 py-2.5 text-left text-sm font-bold text-[#0F62AC] hover:bg-[#0F62AC]/10 sm:hidden dark:border-[#3C8CDC]/40 dark:bg-[#3C8CDC]/10 dark:text-[#69D4FF]"
            >
              Panel administrativo
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
