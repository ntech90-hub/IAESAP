import { useEffect, useState } from 'react';
import { X, BookOpen, FileText, BookMarked, ArrowLeft } from 'lucide-react';
import { api } from '../services/api';
import type { DocumentChunkItem, ReadyDocument, SourceCitation } from '../types';

export type ViewerTarget =
  | { kind: 'citation'; index: number; citation: SourceCitation }
  | { kind: 'document'; documentId: string; documentName: string }
  | null;

interface SourceViewerPanelProps {
  target: ViewerTarget;
  documents: ReadyDocument[];
  selectedDocIds: string[];
  onClose: () => void;
  onInspectDocument: (documentId: string, documentName: string) => void;
}

export function SourceViewerPanel({
  target,
  documents,
  selectedDocIds,
  onClose,
  onInspectDocument,
}: SourceViewerPanelProps) {
  const [loading, setLoading] = useState(false);
  const [docMeta, setDocMeta] = useState<ReadyDocument | null>(null);
  const [chunks, setChunks] = useState<DocumentChunkItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target || target.kind !== 'document') {
      setDocMeta(null);
      setChunks([]);
      setErrorMsg(null);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg(null);

    api
      .getDocumentChunks(target.documentId)
      .then((res) => {
        if (!active) return;
        setDocMeta(res.document);
        setChunks(res.chunks);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'No fue posible cargar la fuente.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target]);

  const activeDocs = documents.filter((d) => selectedDocIds.includes(d.id));

  // En escritorio (lg+) siempre permanece visible como tercera columna estilo NotebookLM;
  // en móvil se abre únicamente cuando hay una cita o documento seleccionado.
  const visibilityClass = target ? 'fixed inset-y-0 right-0 z-40 flex' : 'hidden lg:flex';

  return (
    <aside
      aria-label="Referencias bibliográficas y visor de citas"
      className={`${visibilityClass} w-full max-w-md flex-col border-l border-[#D8E0EA] bg-white shadow-xl lg:static lg:w-88 lg:max-w-none lg:shadow-none xl:w-96 dark:border-slate-800 dark:bg-[#0F2038]`}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#D8E0EA] px-5 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2">
          {target ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver a referencias bibliográficas"
              className="rounded-md p-1 text-[#808080] hover:bg-slate-100 hover:text-[#0F62AC] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}
          {target?.kind === 'citation' ? (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#0F62AC] px-1.5 text-xs font-bold text-white tabular-nums">
              {target.index}
            </span>
          ) : (
            <BookOpen className="h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
          )}
          <h2 className="truncate text-sm font-bold text-[#002E6D] dark:text-white">
            {target?.kind === 'citation'
              ? 'Cita verificada'
              : target?.kind === 'document'
                ? 'Guía de la fuente'
                : 'Referencias activas'}
          </h2>
        </div>

        {target && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar visor de fuente"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#333333] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {!target ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#808080] dark:text-slate-400">
              La IA se apoya únicamente en las{' '}
              <span className="font-semibold text-[#002E6D] tabular-nums dark:text-slate-200">
                {activeDocs.length}
              </span>{' '}
              fuentes seleccionadas. Haz clic en cualquier cita numérica{' '}
              <span className="font-bold text-[#0F62AC] dark:text-[#69D4FF]">[1]</span> del chat o
              en una referencia para leer su extracto literal.
            </p>

            {activeDocs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CCCCCC] p-4 text-center text-xs text-[#808080] dark:border-slate-700 dark:text-slate-400">
                No hay referencias activas. Marca al menos una casilla en el panel{' '}
                <strong className="font-semibold text-[#002E6D] dark:text-slate-200">Fuentes</strong>.
              </div>
            ) : (
              <ol className="divide-y divide-[#D8E0EA] dark:divide-slate-800">
                {activeDocs.map((doc, idx) => (
                  <li key={doc.id} className="py-3.5 first:pt-1">
                    <button
                      type="button"
                      onClick={() => onInspectDocument(doc.id, doc.name)}
                      className="w-full text-left group"
                    >
                      <p className="text-xs font-bold leading-snug text-[#002E6D] group-hover:text-[#0F62AC] group-hover:underline dark:text-slate-100 dark:group-hover:text-[#69D4FF]">
                        <span className="mr-1.5 font-mono text-[11px] text-[#0F62AC] tabular-nums dark:text-[#69D4FF]">
                          [{idx + 1}]
                        </span>
                        {doc.name}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#808080] dark:text-slate-400">
                        {doc.citationReference || doc.originalFilename}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-[#808080] tabular-nums dark:text-slate-500">
                        {(doc.sourceKind ?? 'doc').toUpperCase()} · {doc.chunkCount} fragmentos
                      </p>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : target.kind === 'citation' ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0F62AC] dark:text-[#69D4FF]">
                Documento fuente
              </p>
              <h3 className="mt-1 text-base font-bold leading-snug text-[#002E6D] dark:text-white">
                {target.citation.documentName}
              </h3>
              <p className="mt-1 text-xs text-[#808080] tabular-nums dark:text-slate-400">
                {target.citation.page ? `Página ${target.citation.page}` : 'Fragmento indexado'}
                {target.citation.section ? ` · ${target.citation.section}` : ''}
              </p>
            </div>

            {target.citation.citationReference && (
              <div className="rounded-md border border-[#D8E0EA] bg-[#F5F7FA] p-3 text-xs leading-relaxed text-[#333333] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-[#002E6D] dark:text-slate-100">
                  <BookMarked className="h-3.5 w-3.5 text-[#0F62AC] dark:text-[#69D4FF]" />
                  Referencia bibliográfica
                </p>
                <p>{target.citation.citationReference}</p>
              </div>
            )}

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#808080] dark:text-slate-400">
                Extracto literal consultado por la IA
              </p>
              <blockquote className="rounded-md border border-[#0F62AC]/25 bg-[#0F62AC]/[0.04] p-4 text-sm leading-relaxed text-[#333333] dark:border-[#3C8CDC]/40 dark:bg-[#0F62AC]/15 dark:text-slate-100">
                “{target.citation.excerpt}”
              </blockquote>
            </div>

            <button
              type="button"
              onClick={() =>
                onInspectDocument(target.citation.documentId, target.citation.documentName)
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#0F62AC]/35 bg-white px-4 py-2 text-sm font-semibold text-[#0F62AC] transition-colors hover:bg-[#0F62AC]/5 dark:border-[#3C8CDC]/50 dark:bg-slate-900 dark:text-[#69D4FF] dark:hover:bg-slate-800"
            >
              <FileText className="h-4 w-4" />
              Ver todos los fragmentos de esta fuente
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold leading-snug text-[#002E6D] dark:text-white">
                {docMeta?.name ?? target.documentName}
              </h3>
              {docMeta && (
                <p className="mt-1 text-xs text-[#808080] tabular-nums dark:text-slate-400">
                  {docMeta.originalFilename} · {docMeta.chunkCount} fragmentos
                </p>
              )}
            </div>

            {docMeta?.citationReference && (
              <div className="rounded-md border border-[#D8E0EA] bg-[#F5F7FA] p-3 text-xs leading-relaxed text-[#333333] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-[#002E6D] dark:text-slate-100">
                  <BookMarked className="h-3.5 w-3.5 text-[#0F62AC] dark:text-[#69D4FF]" />
                  Referencia bibliográfica
                </p>
                <p>{docMeta.citationReference}</p>
              </div>
            )}

            {loading && (
              <p className="text-sm text-[#808080] dark:text-slate-400">Cargando contenido...</p>
            )}

            {errorMsg && (
              <p role="alert" className="rounded-md bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            {!loading && !errorMsg && (
              <div className="space-y-3">
                {chunks.map((ch) => (
                  <article
                    key={ch.id}
                    className="rounded-md border border-[#D8E0EA] bg-[#F5F7FA]/70 p-3.5 text-sm leading-relaxed text-[#333333] dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-200"
                  >
                    <p className="mb-1.5 text-[11px] font-semibold text-[#0F62AC] tabular-nums dark:text-[#69D4FF]">
                      {ch.page ? `Página ${ch.page}` : `Fragmento ${ch.chunkIndex + 1}`}
                      {ch.section ? ` · ${ch.section}` : ''}
                    </p>
                    <p className="text-[13px] leading-relaxed">{ch.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
