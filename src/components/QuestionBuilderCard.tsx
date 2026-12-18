import { useState, useEffect } from 'react';
import { Copy, Check, ExternalLink, Info } from 'lucide-react';

export const MODALITY_OPTIONS = [
  'Contratación directa',
  'Mínima cuantía',
  'Selección abreviada de menor cuantía',
  'Licitación pública',
  'Etapa de planeación',
  'Etapa de ejecución',
  'Liquidación del contrato',
] as const;

export const TOPIC_OPTIONS = [
  'Requisitos',
  'Documentos exigidos',
  'Plazos',
  'Pasos a seguir',
  'Responsabilidades de la entidad',
] as const;

export const FORMAT_OPTIONS = [
  'Lista de pasos',
  'Cuadro comparativo',
  'Resumen por puntos clave',
] as const;

type Modality = (typeof MODALITY_OPTIONS)[number];
type Topic = (typeof TOPIC_OPTIONS)[number];
type AnswerFormat = (typeof FORMAT_OPTIONS)[number];

function buildPromptText(
  modality: Modality,
  topic: Topic,
  format: AnswerFormat,
  includeArticle: boolean,
): string {
  const modalityLower = modality.toLowerCase();
  const isStage =
    modality.startsWith('Etapa') || modality === 'Liquidación del contrato';
  const contextPhrase = isStage
    ? `en la ${modalityLower}`
    : `en un proceso de ${modalityLower}`;

  const questionCoreByTopic: Record<Topic, string> = {
    Requisitos: `¿qué requisitos se exigen ${contextPhrase}?`,
    'Documentos exigidos': `¿qué documentos se exigen ${contextPhrase}?`,
    Plazos: `¿cuáles son los plazos aplicables ${contextPhrase}?`,
    'Pasos a seguir': `¿cuáles son los pasos a seguir ${contextPhrase}?`,
    'Responsabilidades de la entidad': `¿cuáles son las responsabilidades de la entidad ${contextPhrase}?`,
  };

  const formatPhraseByOption: Record<AnswerFormat, string> = {
    'Lista de pasos': 'en una lista de pasos numerada',
    'Cuadro comparativo': 'en un cuadro comparativo',
    'Resumen por puntos clave': 'en un resumen por puntos clave',
  };

  const articleClause = includeArticle
    ? ' e indica el artículo o la norma que lo sustenta.'
    : '.';

  return `Según el libro, ${questionCoreByTopic[topic]} Preséntalo ${formatPhraseByOption[format]}${articleClause}`;
}

interface QuestionBuilderCardProps {
  onOpenAssistant: (question: string) => void;
  opening?: boolean;
}

export function QuestionBuilderCard({
  onOpenAssistant,
  opening = false,
}: QuestionBuilderCardProps) {
  const [modality, setModality] = useState<Modality>('Mínima cuantía');
  const [topic, setTopic] = useState<Topic>('Documentos exigidos');
  const [format, setFormat] = useState<AnswerFormat>('Resumen por puntos clave');
  const [includeArticle, setIncludeArticle] = useState(true);
  const [questionText, setQuestionText] = useState(() =>
    buildPromptText('Mínima cuantía', 'Documentos exigidos', 'Resumen por puntos clave', true),
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setQuestionText(buildPromptText(modality, topic, format, includeArticle));
  }, [modality, topic, format, includeArticle]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(questionText.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignorar si el navegador restringe el portapapeles
    }
  }

  async function handleOpenAndPaste() {
    try {
      await navigator.clipboard.writeText(questionText.trim());
    } catch {
      // continuar abriendo el asistente aunque el portapapeles no esté disponible
    }
    onOpenAssistant(questionText.trim());
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#002E6D] dark:text-white">
          Prepara tu pregunta
        </h2>
        <p className="mt-1 text-sm text-[#333333]/75 dark:text-slate-300">
          Una buena pregunta te da una buena respuesta. Elige las opciones:
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="qb-modality"
            className="mb-1.5 block text-xs font-bold text-[#333333] dark:text-slate-200"
          >
            1. Modalidad o etapa
          </label>
          <select
            id="qb-modality"
            value={modality}
            onChange={(e) => setModality(e.target.value as Modality)}
            className="w-full rounded-md border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#333333] transition-colors focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {MODALITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="qb-topic"
            className="mb-1.5 block text-xs font-bold text-[#333333] dark:text-slate-200"
          >
            2. Qué necesitas saber
          </label>
          <select
            id="qb-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value as Topic)}
            className="w-full rounded-md border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#333333] transition-colors focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {TOPIC_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
        <div>
          <label
            htmlFor="qb-format"
            className="mb-1.5 block text-xs font-bold text-[#333333] dark:text-slate-200"
          >
            3. Cómo quieres la respuesta
          </label>
          <select
            id="qb-format"
            value={format}
            onChange={(e) => setFormat(e.target.value as AnswerFormat)}
            className="w-full rounded-md border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#333333] transition-colors focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 pb-2.5 text-sm font-semibold text-[#333333] dark:text-slate-200">
          <input
            type="checkbox"
            checked={includeArticle}
            onChange={(e) => setIncludeArticle(e.target.checked)}
            className="h-4 w-4 rounded border-[#CCCCCC] text-[#0F62AC] focus:ring-[#0F62AC]"
          />
          <span>Pedir el artículo o la norma</span>
        </label>
      </div>

      <div>
        <label
          htmlFor="qb-prompt"
          className="mb-1.5 block text-xs font-bold text-[#333333] dark:text-slate-200"
        >
          Tu pregunta (puedes editarla)
        </label>
        <textarea
          id="qb-prompt"
          rows={4}
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          className="w-full resize-y rounded-md border border-[#D8E0EA] bg-[#F5F7FA] px-3.5 py-3 text-sm leading-relaxed text-[#333333] focus:border-[#0F62AC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#0F62AC]/45 bg-white px-4 py-2.5 text-sm font-bold text-[#0F62AC] transition-colors hover:bg-[#0F62AC]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] sm:col-span-4 whitespace-nowrap dark:border-[#3C8CDC]/60 dark:bg-transparent dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC]/10"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copiado' : '1. Copiar'}
        </button>

        <button
          type="button"
          disabled={opening || !questionText.trim()}
          onClick={handleOpenAndPaste}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0F62AC] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-60 sm:col-span-8 whitespace-nowrap"
        >
          {opening ? 'Abriendo asistente...' : '2. Abrir el asistente y pegar'}
          <ExternalLink className="h-4 w-4" />
        </button>
      </div>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-[#808080] dark:text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
        <span>
          La pregunta se copia automáticamente y se carga en el cuaderno documental integrado para
          responder solo con base en las fuentes activas.
        </span>
      </p>
    </div>
  );
}
