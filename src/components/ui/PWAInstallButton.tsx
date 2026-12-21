import { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { ModalDialog } from './ModalDialog';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Instalar aplicación"
        className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#0F62AC]/35 bg-[#0F62AC]/8 px-2.5 py-1.5 text-xs font-bold text-[#0F62AC] transition-colors hover:bg-[#0F62AC] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] dark:border-[#69D4FF]/40 dark:bg-[#3C8CDC]/15 dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC] dark:hover:text-[#002E6D] ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Instalar en iPhone o iPad"
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#0F62AC]/35 bg-[#0F62AC]/8 px-2.5 py-1.5 text-xs font-bold text-[#0F62AC] transition-colors hover:bg-[#0F62AC] hover:text-white dark:border-[#69D4FF]/40 dark:bg-[#3C8CDC]/15 dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC] dark:hover:text-[#002E6D] ${className}`}
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className={compact ? 'hidden sm:inline' : 'inline'}>Instalar app</span>
        </button>

        <ModalDialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Instalar en iPhone o iPad"
          titleId="pwa-ios-guide-title"
          maxWidthClass="max-w-sm"
          closeLabel="Cerrar guía de instalación"
          footer={
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D]"
            >
              Entendido
            </button>
          }
        >
          <ol className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
              <span>
                Toca el botón <strong>Compartir</strong> en la barra de Safari.
              </span>
            </li>
            <li>
              <strong>2.</strong> Desplázate hacia abajo y selecciona{' '}
              <strong>Agregar a pantalla de inicio</strong>.
            </li>
            <li>
              <strong>3.</strong> Confirma con <strong>Agregar</strong> para abrirla como app.
            </li>
          </ol>
        </ModalDialog>
      </>
    );
  }

  return null;
}
