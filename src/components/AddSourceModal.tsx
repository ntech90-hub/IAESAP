import { useState, type FormEvent } from 'react';
import { X, Upload, BookMarked, FileText } from 'lucide-react';
import { api } from '../services/api';
import type { AnythingLLMSyncResult, ReadyDocument } from '../types';

interface AddSourceModalProps {
  open: boolean;
  conversationId?: string | null;
  onClose: () => void;
  onAdded: (doc: ReadyDocument, sync: AnythingLLMSyncResult) => void;
}

const TEMPORARY_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.html,.htm,.json,.xml,.rtf,.odt,.ods,.odp,.epub,.png,.jpg,.jpeg,.webp,.gif';

type ModalTab = 'file' | 'reference';

export function AddSourceModal({
  open,
  conversationId,
  onClose,
  onAdded,
}: AddSourceModalProps) {
  const [tab, setTab] = useState<ModalTab>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docName, setDocName] = useState('');
  const [citationRef, setCitationRef] = useState('');
  const [refContent, setRefContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  function resetAndClose() {
    setSelectedFile(null);
    setDocName('');
    setCitationRef('');
    setRefContent('');
    setErrorMsg(null);
    onClose();
  }

  async function handleFileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Selecciona un archivo PDF, Word, Excel, PowerPoint, texto o imagen.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.uploadSource(
        selectedFile,
        docName,
        citationRef,
        conversationId ?? undefined,
      );
      onAdded(res.document, res.sync);
      resetAndClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No fue posible adjuntar el archivo temporal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReferenceSubmit(e: FormEvent) {
    e.preventDefault();
    if (docName.trim().length < 3) {
      setErrorMsg('Ingresa un título de al menos 3 caracteres.');
      return;
    }
    if (refContent.trim().length < 20) {
      setErrorMsg('Pega el extracto o contenido de la referencia (mínimo 20 caracteres).');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.addReferenceSource({
        title: docName.trim(),
        citationReference: citationRef.trim(),
        content: refContent.trim(),
        conversationId: conversationId ?? undefined,
      });
      onAdded(res.document, res.sync);
      resetAndClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No fue posible guardar la referencia temporal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-source-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#D8E0EA] bg-white text-[#333333] shadow-lg dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D8E0EA] px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 id="add-source-title" className="text-base font-bold text-[#002E6D] dark:text-white">
              Adjuntar fuente temporal al chat
            </h2>
            <p className="mt-0.5 text-xs text-[#808080] dark:text-slate-400">
              Se adhiere al workspace en su formato original para análisis completo y se retira al eliminar la fuente o la conversación.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar"
            className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#333333] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="shrink-0 border-b border-[#D8E0EA] px-4 pt-2.5 sm:px-6 sm:pt-3 dark:border-slate-800">
          <div className="flex gap-4 overflow-x-auto sm:gap-6">
            <button
              type="button"
              onClick={() => {
                setTab('file');
                setErrorMsg(null);
              }}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 pb-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                tab === 'file'
                  ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                  : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Upload className="h-4 w-4" />
              Subir PDF o documento
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('reference');
                setErrorMsg(null);
              }}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 pb-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                tab === 'reference'
                  ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                  : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <BookMarked className="h-4 w-4" />
              Referencia bibliográfica
            </button>
          </div>
        </div>

        {tab === 'file' ? (
          <form onSubmit={handleFileSubmit} className="space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <label
                htmlFor="source-file-input"
                className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#0F62AC]/45 bg-[#F5F7FA] px-4 py-5 text-center transition-colors hover:border-[#0F62AC] hover:bg-[#0F62AC]/5 sm:py-6 dark:border-slate-600 dark:bg-slate-900/50 dark:hover:border-[#3C8CDC]"
              >
                <FileText className="mb-2 h-7 w-7 text-[#0F62AC] dark:text-[#69D4FF]" />
                <span className="text-sm font-semibold text-[#002E6D] dark:text-white">
                  {selectedFile
                    ? selectedFile.name
                    : 'Selecciona PDF, Word, Excel, PowerPoint, texto o imagen'}
                </span>
                <span className="mt-1 text-xs text-[#808080] dark:text-slate-400">
                  Máx. 20 MB · Conserva su formato original (sin convertir a TXT) para análisis completo en AnythingLLM
                </span>
                <input
                  id="source-file-input"
                  type="file"
                  accept={TEMPORARY_ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setSelectedFile(f);
                    if (f && !docName.trim()) {
                      setDocName(f.name.replace(/\.[^.]+$/, ''));
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <label htmlFor="source-doc-name" className="mb-1 block text-xs font-semibold">
                Nombre visible de la fuente
              </label>
              <input
                id="source-doc-name"
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Ej. Plan Nacional de Desarrollo 2022-2026"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="source-citation-file" className="mb-1 block text-xs font-semibold">
                Referencia bibliográfica (opcional, APA o normativa)
              </label>
              <input
                id="source-citation-file"
                type="text"
                value={citationRef}
                onChange={(e) => setCitationRef(e.target.value)}
                placeholder="Ej. DNP. (2023). Bases del Plan Nacional de Desarrollo. Bogotá D. C."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-[#333333] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedFile}
                className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
              >
                {submitting ? 'Indexando...' : 'Agregar e indexar'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleReferenceSubmit} className="space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <label htmlFor="ref-title" className="mb-1 block text-xs font-semibold">
                Título de la referencia
              </label>
              <input
                id="ref-title"
                type="text"
                required
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Ej. Artículo 209 de la Constitución Política"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="ref-citation" className="mb-1 block text-xs font-semibold">
                Cita bibliográfica (opcional)
              </label>
              <input
                id="ref-citation"
                type="text"
                value={citationRef}
                onChange={(e) => setCitationRef(e.target.value)}
                placeholder="Ej. Asamblea Nacional Constituyente. (1991). Constitución Política de Colombia, art. 209."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="ref-content" className="mb-1 block text-xs font-semibold">
                Texto o extracto de la fuente
              </label>
              <textarea
                id="ref-content"
                rows={6}
                required
                value={refContent}
                onChange={(e) => setRefContent(e.target.value)}
                placeholder="Pega aquí el contenido textual, apuntes, artículo o resumen de la referencia bibliográfica que la IA debe consultar..."
                className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm leading-relaxed text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-[#333333] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
              >
                {submitting ? 'Guardando...' : 'Guardar referencia'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
