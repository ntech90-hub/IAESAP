import type { RefObject } from 'react';
import { Check, Copy } from 'lucide-react';
import { StatusBanner } from '../ui/StatusBanner';
import { renderGroundedText } from './renderGroundedText';
import type { ChatMessage, SourceCitation } from '../../types';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingContent: string;
  streamingSources: SourceCitation[];
  statusMessage: string | null;
  errorMsg: string | null;
  copiedId: string | null;
  bottomRef: RefObject<HTMLDivElement | null>;
  onSelectCitation: (index: number, citation: SourceCitation) => void;
  onCopy: (id: string, text: string) => void;
}

export function ChatMessageList({
  messages,
  isStreaming,
  streamingContent,
  streamingSources,
  statusMessage,
  errorMsg,
  copiedId,
  bottomRef,
  onSelectCitation,
  onCopy,
}: ChatMessageListProps) {
  return (
    <>
      {messages.map((msg) => (
        <article
          key={msg.id}
          className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
        >
          <div
            className={`max-w-[90%] rounded-lg px-4 py-3 text-sm leading-relaxed sm:max-w-[84%] ${
              msg.role === 'user'
                ? 'bg-[#0F62AC] text-white'
                : 'border border-[#D8E0EA] bg-white text-[#333333] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-100'
            }`}
          >
            <div className="whitespace-pre-wrap">
              {msg.role === 'assistant'
                ? renderGroundedText(msg.content, msg.sources, onSelectCitation)
                : msg.content}
            </div>

            {msg.role === 'assistant' && (
              <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                {msg.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.sources.map((src, idx) => (
                      <button
                        key={`${msg.id}-src-${idx}`}
                        type="button"
                        onClick={() => onSelectCitation(idx + 1, src)}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#D8E0EA] bg-[#F5F7FA] px-2 py-1 text-[11px] font-medium text-[#333333] transition-colors hover:border-[#0F62AC] hover:text-[#0F62AC] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-[#3C8CDC] dark:hover:text-[#69D4FF]"
                      >
                        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F62AC] px-1 text-[10px] font-bold text-white tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="truncate max-w-[180px]">{src.documentName}</span>
                        {src.page && (
                          <span className="text-[#808080] tabular-nums dark:text-slate-400">
                            p.{src.page}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-[#808080] dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => onCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1.5 hover:text-[#002E6D] dark:hover:text-slate-100"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar respuesta
                      </>
                    )}
                  </button>
                  {msg.sources.length > 0 && (
                    <span className="text-[11px]">Haz clic en una cita para ver el texto</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </article>
      ))}

      {isStreaming && (
        <article className="flex justify-start">
          <div className="max-w-[88%] rounded-lg border border-[#D8E0EA] bg-white px-4 py-3 text-sm leading-relaxed text-[#333333] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-100">
            {streamingContent ? (
              <div className="whitespace-pre-wrap">
                {renderGroundedText(streamingContent, streamingSources, onSelectCitation)}
              </div>
            ) : (
              <p className="text-[#808080] dark:text-slate-400">
                {statusMessage ?? 'Escribiendo...'}
              </p>
            )}
          </div>
        </article>
      )}

      {errorMsg && <StatusBanner kind="error" text={errorMsg} />}

      <div ref={bottomRef} />
    </>
  );
}
