import { Send, Square } from 'lucide-react';

interface ChatComposerProps {
  value: string;
  selectedCount: number;
  isStreaming: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
}

export function ChatComposer({
  value,
  selectedCount,
  isStreaming,
  onChange,
  onSend,
  onStop,
}: ChatComposerProps) {
  return (
    <footer className="border-t border-[#D8E0EA] bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-3.5 dark:border-slate-800 dark:bg-[#0F2038]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className="mx-auto flex max-w-3xl items-end gap-2 sm:gap-3"
      >
        <label htmlFor="chat-input" className="sr-only">
          Escribe tu consulta sobre las fuentes del workspace y las fuentes locales adicionales
        </label>
        <textarea
          id="chat-input"
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={
            selectedCount === 0
              ? 'Pregunta a las fuentes del workspace...'
              : `Pregunta sobre el workspace y ${selectedCount} fuente(s)...`
          }
          className="flex-1 resize-none rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 sm:px-3.5 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-[#333333] transition-colors hover:bg-slate-100 whitespace-nowrap sm:gap-2 sm:px-4 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Square className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Detener</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!value.trim()}
            aria-label="Enviar consulta"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md bg-[#0F62AC] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-50 whitespace-nowrap sm:gap-2 sm:px-4"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        )}
      </form>
    </footer>
  );
}
