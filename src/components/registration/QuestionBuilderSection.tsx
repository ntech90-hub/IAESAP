import { Check, Copy } from 'lucide-react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import {
  FORMATO_OPTIONS,
  FORM_INPUT_CLASS,
  NECESITO_OPTIONS,
  TEMA_OPTIONS,
} from './questionBuilderConfig';

interface QuestionBuilderSectionProps {
  tema: string;
  necesito: string;
  formato: string;
  incluirNorma: boolean;
  copyStatus: 'idle' | 'copied' | 'error';
  textareaProps: UseFormRegisterReturn;
  onChange: (next: {
    tema?: string;
    necesito?: string;
    formato?: string;
    norma?: boolean;
  }) => void;
  onCopy: () => void;
}

export function QuestionBuilderSection({
  tema,
  necesito,
  formato,
  incluirNorma,
  copyStatus,
  textareaProps,
  onChange,
  onCopy,
}: QuestionBuilderSectionProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F62AC] dark:text-[#69D4FF]">
          1. Prepara tu pregunta
        </h3>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F62AC] hover:text-[#002E6D] dark:text-[#69D4FF] dark:hover:text-white"
        >
          {copyStatus === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Copiada
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar pregunta
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sel-tema" className="mb-1 block text-xs font-semibold">
            Modalidad o etapa
          </label>
          <select
            id="sel-tema"
            value={tema}
            onChange={(e) => onChange({ tema: e.target.value })}
            className={FORM_INPUT_CLASS}
          >
            {TEMA_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="sel-necesito" className="mb-1 block text-xs font-semibold">
            Qué necesitas saber
          </label>
          <select
            id="sel-necesito"
            value={necesito}
            onChange={(e) => onChange({ necesito: e.target.value })}
            className={FORM_INPUT_CLASS}
          >
            {NECESITO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="sel-formato" className="mb-1 block text-xs font-semibold">
            Cómo quieres la respuesta
          </label>
          <select
            id="sel-formato"
            value={formato}
            onChange={(e) => onChange({ formato: e.target.value })}
            className={FORM_INPUT_CLASS}
          >
            {FORMATO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end pb-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#333333] dark:text-slate-200">
            <input
              id="chk-norma"
              type="checkbox"
              checked={incluirNorma}
              onChange={(e) => onChange({ norma: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
            />
            <span>Pedir el artículo o la norma</span>
          </label>
        </div>
      </div>

      <div>
        <label htmlFor="preparedQuestion" className="mb-1 block text-xs font-semibold">
          Tu pregunta (puedes editarla antes de ingresar)
        </label>
        <textarea
          id="preparedQuestion"
          rows={3}
          {...textareaProps}
          className={`${FORM_INPUT_CLASS} resize-y leading-relaxed`}
        />
      </div>

      {copyStatus === 'error' && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          No se pudo copiar automáticamente. Selecciona el texto y cópialo.
        </p>
      )}
    </div>
  );
}
