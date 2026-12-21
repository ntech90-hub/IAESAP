import type { ReactNode } from 'react';
import type { SourceCitation } from '../../types';

export function stripReasoningText(content: string): string {
  let cleaned = content;
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*?<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*$/gi, '');
  cleaned = cleaned.replace(/<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  return cleaned.trim();
}

/**
 * Renderiza texto de respuesta con formato básico (negritas **texto**) y citas
 * numéricas clicables estilo NotebookLM ([1], [2], etc.).
 */
export function renderGroundedText(
  content: string,
  sources: SourceCitation[],
  onSelectCitation: (index: number, citation: SourceCitation) => void,
): ReactNode[] {
  const cleaned = stripReasoningText(content);
  const tokenRe = /(\[\d+\]|\*\*[^*]+\*\*)/g;
  const parts = cleaned.split(tokenRe);

  return parts.map((part, idx) => {
    const citeMatch = part.match(/^\[(\d+)\]$/);
    if (citeMatch) {
      const citeNum = Number.parseInt(citeMatch[1], 10);
      const citation = sources[citeNum - 1];
      if (citation) {
        return (
          <button
            key={`cite-${idx}-${citeNum}`}
            type="button"
            onClick={() => onSelectCitation(citeNum, citation)}
            title={`${citation.documentName}${citation.page ? ` · pág. ${citation.page}` : ''}`}
            className="mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-[1px] items-center justify-center rounded-full bg-[#0F62AC]/12 px-1 text-[10px] font-bold text-[#0F62AC] transition-colors hover:bg-[#0F62AC] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#3C8CDC] tabular-nums dark:bg-[#3C8CDC]/25 dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC] dark:hover:text-[#002E6D]"
          >
            {citeNum}
          </button>
        );
      }
      return <span key={`plain-${idx}`}>{part}</span>;
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`bold-${idx}`} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    return <span key={`txt-${idx}`}>{part}</span>;
  });
}
