interface EsapLogoProps {
  /** Oculta el nombre de la aplicación que puede acompañar al logo */
  compact?: boolean;
  /** Incluye la leyenda obligatoria «Vigilada MinEducación» (Resolución 12220 de 2016) */
  showVigilada?: boolean;
  /** Nombre de la aplicación que acompaña al logo */
  derivedName?: string;
  /** Versión en negativo (blanco puro) para fondos institucionales oscuros */
  inverted?: boolean;
  /** Escala de tamaño del símbolo */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const LOGO_HEIGHT: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 40,
  lg: 48,
};

/**
 * Recreación geométrica del logosímbolo oficial de la ESAP (diseño de Dicken Castro):
 * pirámide triangular de 10 círculos (filas 1-2-3-4) con separación X/4 y las
 * letras E-S-A-P caladas en la fila inferior.
 *
 * Planimetría base: diámetro X = 16 (radio 8), separación X/4 = 4, paso horizontal = 20,
 * paso vertical = 20 * √3 / 2 ≈ 17.32.
 */
export function EsapLogo({
  compact = false,
  showVigilada = false,
  derivedName,
  inverted = false,
  size = 'md',
  className = '',
}: EsapLogoProps) {
  const height = LOGO_HEIGHT[size];

  const dividerClass = inverted
    ? 'bg-white/40'
    : 'bg-[#CCCCCC] dark:bg-slate-600';

  const vigiladaTextClass = inverted
    ? 'text-white/90'
    : 'text-[#808080] dark:text-slate-400';

  const primaryTextClass = inverted
    ? 'text-white'
    : 'text-[#333333] dark:text-white';
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {showVigilada && (
        <div className="flex items-center gap-1.5 shrink-0" aria-label="Vigilada MinEducación">
          <span
            className={`text-[7.5px] leading-none tracking-[0.04em] whitespace-nowrap [writing-mode:vertical-rl] rotate-180 ${vigiladaTextClass}`}
            style={{ fontFamily: 'var(--font-vigilada)' }}
          >
            Vigilada MinEducación
          </span>
          <span
            className={`w-px shrink-0 ${dividerClass}`}
            style={{ height: `${height}px` }}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="inline-flex items-center gap-2.5 shrink-0">
        <img
          src={
            inverted
              ? '/assets/Logo-ESAP-Horizontal-Blanco.png'
              : '/assets/Logo-ESAP-Horizontal-Color.png'
          }
          alt="Escuela Superior de Administración Pública (ESAP)"
          style={{ height: `${height}px` }}
          className={`w-auto shrink-0 object-contain ${inverted ? '' : 'dark:hidden'}`}
        />
        {!inverted && (
          <img
            src="/assets/Logo-ESAP-Horizontal-Blanco.png"
            alt=""
            aria-hidden="true"
            style={{ height: `${height}px` }}
            className="hidden w-auto shrink-0 object-contain dark:block"
          />
        )}

        {!compact && derivedName && (
          <>
            <span
              className={`w-px shrink-0 ${dividerClass}`}
              style={{ height: `${Math.round(height * 0.85)}px` }}
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col justify-center leading-tight">
              <span
                className={`${size === 'sm' ? 'text-sm' : 'text-[15px]'} font-bold tracking-tight whitespace-nowrap ${primaryTextClass}`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {derivedName}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
