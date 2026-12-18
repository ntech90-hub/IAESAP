import { useId } from 'react';

interface EsapLogoProps {
  /** Muestra únicamente el logosímbolo piramidal sin texto lateral */
  compact?: boolean;
  /** Incluye la leyenda obligatoria «Vigilada MinEducación» (Resolución 12220 de 2016) */
  showVigilada?: boolean;
  /** Marca derivada según Manual de Identidad (Nunito Sans Bold + ESAP en Black) */
  derivedName?: string;
  /** Versión en negativo (blanco puro) para fondos institucionales oscuros */
  inverted?: boolean;
  /** Escala de tamaño del símbolo */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SYMBOL_HEIGHT: Record<'sm' | 'md' | 'lg', number> = {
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
  const maskId = `esap-pyramid-mask-${useId().replace(/:/g, '')}`;
  const height = SYMBOL_HEIGHT[size];
  const width = Math.round((height * 84) / 72);

  const symbolFillClass = inverted
    ? 'fill-white'
    : 'fill-[#0F62AC] dark:fill-white';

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
        <svg
          width={width}
          height={height}
          viewBox="0 0 84 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Logosímbolo institucional de la Escuela Superior de Administración Pública ESAP"
          className="shrink-0"
        >
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="84" height="72" fill="black" />
              {/* Fila 1 (1 círculo) */}
              <circle cx="42" cy="10" r="8" fill="white" />
              {/* Fila 2 (2 círculos) */}
              <circle cx="32" cy="27.32" r="8" fill="white" />
              <circle cx="52" cy="27.32" r="8" fill="white" />
              {/* Fila 3 (3 círculos) */}
              <circle cx="22" cy="44.64" r="8" fill="white" />
              <circle cx="42" cy="44.64" r="8" fill="white" />
              <circle cx="62" cy="44.64" r="8" fill="white" />
              {/* Fila 4 (4 círculos con letras E S A P caladas) */}
              <circle cx="12" cy="61.96" r="8" fill="white" />
              <circle cx="32" cy="61.96" r="8" fill="white" />
              <circle cx="52" cy="61.96" r="8" fill="white" />
              <circle cx="72" cy="61.96" r="8" fill="white" />

              {/* Calado tipográfico E - S - A - P en negro dentro de la máscara */}
              <g
                fill="black"
                fontFamily="'Nunito Sans', Arial, sans-serif"
                fontWeight="900"
                fontSize="11.2"
                textAnchor="middle"
                dominantBaseline="central"
              >
                <text x="12" y="62.2">E</text>
                <text x="32" y="62.2">S</text>
                <text x="52" y="62.2">A</text>
                <text x="72" y="62.2">P</text>
              </g>
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="84"
            height="72"
            mask={`url(#${maskId})`}
            className={symbolFillClass}
          />
        </svg>

        {!compact && !derivedName && (
          <div className="flex flex-col justify-center leading-tight">
            <span
              className={`font-black tracking-[0.06em] ${size === 'sm' ? 'text-base' : 'text-lg'} ${primaryTextClass}`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ESAP
            </span>
            <span
              className={`text-[10.5px] font-semibold tracking-tight whitespace-nowrap ${
                inverted ? 'text-white/85' : 'text-[#808080] dark:text-slate-300'
              }`}
            >
              Escuela Superior de Administración Pública
            </span>
          </div>
        )}
      </div>

      {!compact && derivedName && (
        <>
          <span
            className={`w-px shrink-0 ${dividerClass}`}
            style={{ height: `${Math.round(height * 0.85)}px` }}
            aria-hidden="true"
          />
          <div className="flex flex-col justify-center leading-tight min-w-0">
            <span
              className={`${size === 'sm' ? 'text-sm' : 'text-[15px]'} font-bold tracking-tight whitespace-nowrap ${primaryTextClass}`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {derivedName}{' '}
              <span className="font-black tracking-[0.06em]">ESAP</span>
            </span>
            <span
              className={`text-[10px] font-semibold whitespace-nowrap hidden sm:inline ${
                inverted ? 'text-white/80' : 'text-[#808080] dark:text-slate-400'
              }`}
            >
              Escuela Superior de Administración Pública
            </span>
          </div>
        </>
      )}
    </div>
  );
}
