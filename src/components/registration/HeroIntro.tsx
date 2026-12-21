import { ArrowDown, CheckCircle2 } from 'lucide-react';

interface HeroIntroProps {
  onJumpToForm: () => void;
}

const HIGHLIGHTS = [
  'Herramienta de la ESAP para la gestión pública territorial',
  'Cada respuesta trae la cita verificable de la fuente',
  'Funciona en el computador y en el celular',
];

export function HeroIntro({ onJumpToForm }: HeroIntroProps) {
  return (
    <div className="space-y-6 lg:sticky lg:top-28 lg:col-span-5">
      <p className="inline-block border-l-2 border-[#69D4FF] pl-3 text-xs font-bold uppercase tracking-wider text-sky-100">
        Asistencia técnica territorial · ESAP
      </p>

      <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
        Resuelve tus dudas de{' '}
        <span className="text-[#9EE0FF]">contratación estatal</span>
      </h1>

      <p className="text-base leading-relaxed text-sky-50/95 sm:text-lg">
        Un asistente con inteligencia artificial que responde con base en el libro de Contratación
        Estatal de la ESAP y los documentos oficiales, mostrándote la cita exacta de cada respuesta.
      </p>

      <ul className="space-y-3 pt-2 text-sm text-white/95">
        {HIGHLIGHTS.map((item) => (
          <li key={item} className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9EE0FF]" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="pt-2">
        <p className="mb-2.5 text-sm text-sky-100">¿Ya sabes qué preguntar?</p>
        <button
          type="button"
          onClick={onJumpToForm}
          className="inline-flex items-center gap-2 rounded-md border border-white/70 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white hover:text-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Ir directo al registro e ingresar
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
