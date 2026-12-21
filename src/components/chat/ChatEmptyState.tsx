import { Sparkles } from 'lucide-react';

interface ChatEmptyStateProps {
  onSelectPrompt: (prompt: string) => void;
}

const QUICK_ACTIONS = [
  {
    label: 'Resumir fuentes disponibles',
    prompt:
      'Haz un resumen ejecutivo con las ideas principales de las fuentes disponibles y cita cada punto cuando haya referencias.',
  },
  {
    label: 'Puntos y normas clave',
    prompt:
      '¿Cuáles son los entregables, lineamientos o normas clave mencionados en las fuentes disponibles?',
  },
  {
    label: 'Preguntas de verificación',
    prompt:
      'Genera preguntas de estudio y verificación basadas únicamente en las fuentes disponibles.',
  },
];

const EXAMPLE_PROMPTS = [
  '¿Los requisitos habilitantes (jurídicos, financieros, técnicos y de experiencia) son proporcionales al objeto y no restringen artificialmente la pluralidad de oferentes?',
  '¿La modalidad elegida (licitación pública, selección abreviada, mérito, mínima cuantía o contratación directa) corresponde legalmente al objeto y a la cuantía?',
  '¿Está claramente delimitada la frontera entre supervisión (entidad) e interventoría (cuando aplique por ley o complejidad) para evitar vacíos o coadministración?',
];

export function ChatEmptyState({ onSelectPrompt }: ChatEmptyStateProps) {
  return (
    <div className="py-8">
      <p className="text-xs font-bold tracking-wide text-[#0F62AC] uppercase dark:text-[#69D4FF]">
        Cuaderno de consulta documental
      </p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#002E6D] sm:text-3xl dark:text-white">
        Pregunta solo sobre tus PDF y referencias
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#333333]/80 dark:text-slate-300">
        Activa o desactiva fuentes en el panel izquierdo. Cada respuesta incluye citas numéricas
        clicables (<span className="font-bold text-[#0F62AC] dark:text-[#69D4FF]">[1]</span>) para
        verificar el fragmento literal y la referencia bibliográfica exacta.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {QUICK_ACTIONS.map((action) => (
          <button
            key={action.label}
            type="button"
            onClick={() => onSelectPrompt(action.prompt)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0F62AC]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F62AC] transition-colors hover:bg-[#0F62AC] hover:text-white dark:border-[#3C8CDC]/40 dark:bg-[#0F2038] dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC] dark:hover:text-[#002E6D]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {action.label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelectPrompt(prompt)}
            className="rounded-lg border border-[#D8E0EA] bg-white p-3.5 text-left text-sm leading-snug text-[#333333] transition-colors hover:border-[#0F62AC] hover:text-[#002E6D] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-300 dark:hover:border-[#3C8CDC] dark:hover:text-white"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
