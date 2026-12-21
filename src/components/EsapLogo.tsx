interface EsapLogoProps {
  /** Usa la composición vertical oficial en espacios compactos */
  compact?: boolean;
  /** Incluye la leyenda obligatoria «Vigilada MinEducación» (Resolución 12220 de 2016) */
  showVigilada?: boolean;
  /** Marca derivada según Manual de Identidad (Nunito Sans Bold + ESAP en Black) */
  derivedName?: string;
  /** Versión en negativo (blanco puro) para fondos institucionales oscuros */
  inverted?: boolean;
  /** Orientación de la marca institucional */
  orientation?: 'horizontal' | 'vertical';
  /** Escala de tamaño del símbolo */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const HORIZONTAL_LOGO_HEIGHT: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 40,
  lg: 48,
};

const VERTICAL_LOGO_HEIGHT: Record<'sm' | 'md' | 'lg', number> = {
  sm: 64,
  md: 80,
  lg: 96,
};

/**
 * La marca usa exclusivamente las composiciones oficiales horizontal y vertical.
 */
export function EsapLogo({
  compact = false,
  showVigilada = false,
  derivedName,
  inverted = false,
  orientation = 'horizontal',
  size = 'md',
  className = '',
}: EsapLogoProps) {
  const logoOrientation = compact ? 'vertical' : orientation;
  const logoHeight =
    logoOrientation === 'vertical'
      ? VERTICAL_LOGO_HEIGHT[size]
      : HORIZONTAL_LOGO_HEIGHT[size];
  const logoWidth =
    logoOrientation === 'vertical'
      ? logoHeight
      : Math.round((logoHeight * 1472) / 450);
  const logoVariant = logoOrientation === 'vertical' ? 'Vertical' : 'Horizontal';
  const colorLogoSrc = `/assets/Logo-ESAP-${logoVariant}-Color.png`;
  const whiteLogoSrc = `/assets/Logo-ESAP-${logoVariant}-Blanco.png`;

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
            className={`text-[6.5px] leading-none tracking-[0.04em] whitespace-nowrap [writing-mode:vertical-rl] rotate-180 ${vigiladaTextClass}`}
            style={{ fontFamily: 'var(--font-vigilada)' }}
          >
            Vigilada MinEducación
          </span>
          <span
            className={`w-px shrink-0 ${dividerClass}`}
            style={{ height: `${logoHeight}px` }}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="inline-flex items-center gap-2.5 shrink-0">
        {inverted ? (
          <img
            src={whiteLogoSrc}
            alt="Escuela Superior de Administración Pública - ESAP"
            className="shrink-0"
            width={logoWidth}
            height={logoHeight}
          />
        ) : (
          <>
            <img
              src={colorLogoSrc}
              alt="Escuela Superior de Administración Pública - ESAP"
              className="shrink-0 dark:hidden"
              width={logoWidth}
              height={logoHeight}
            />
            <img
              src={whiteLogoSrc}
              alt="Escuela Superior de Administración Pública - ESAP"
              className="hidden shrink-0 dark:block"
              width={logoWidth}
              height={logoHeight}
            />
          </>
        )}
      </div>

      {!compact && derivedName && (
        <>
          <span
            className={`hidden w-px shrink-0 sm:inline-block ${dividerClass}`}
            style={{ height: `${Math.round(logoHeight * 0.85)}px` }}
            aria-hidden="true"
          />
          <div className="hidden min-w-0 flex-col justify-center leading-tight sm:flex">
            <span
              className={`${size === 'sm' ? 'text-sm' : 'text-[15px]'} truncate font-bold tracking-tight ${primaryTextClass}`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {derivedName}{' '}
              <span className="font-black tracking-[0.06em]">ESAP</span>
            </span>
            <span
              className={`hidden text-[10px] font-semibold whitespace-nowrap md:inline ${
                inverted ? 'text-white/80' : 'text-[#808080] dark:text-slate-400'
              }`}
            >
              ESAP
            </span>
          </div>
        </>
      )}
    </div>
  );
}
