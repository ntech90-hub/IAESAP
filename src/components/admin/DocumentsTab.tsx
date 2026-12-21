import type { RefObject } from 'react';
import {
  FileSpreadsheet,
  LoaderCircle,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { DocumentScopeBadge } from '../ui/DocumentScopeBadge';
import type { AdminDocument, AdminWorkspace } from '../../types';

interface DocumentsTabProps {
  documents: AdminDocument[];
  workspaces: AdminWorkspace[];
  uploadName: string;
  uploadWorkspaceIds: string[];
  uploading: boolean;
  importingCsv: boolean;
  syncing: boolean;
  confirmDeleteDocId: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  csvInputRef: RefObject<HTMLInputElement | null>;
  onUploadNameChange: (value: string) => void;
  onToggleWorkspaceId: (workspaceId: string, checked: boolean) => void;
  onUploadDocument: (file: File | null) => void;
  onImportCsv: (file: File | null) => void;
  onSyncAll: () => void;
  onRequestDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentsTab({
  documents,
  workspaces,
  uploadName,
  uploadWorkspaceIds,
  uploading,
  importingCsv,
  syncing,
  confirmDeleteDocId,
  fileInputRef,
  csvInputRef,
  onUploadNameChange,
  onToggleWorkspaceId,
  onUploadDocument,
  onImportCsv,
  onSyncAll,
  onRequestDelete,
  onConfirmDelete,
}: DocumentsTabProps) {
  const workspaceMap = new Map(workspaces.map((ws) => [ws.id, ws.name]));

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 rounded-lg border border-[#D8E0EA] bg-white p-6 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="space-y-3 lg:col-span-2">
          <div>
            <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
              Cargar documento permanente al workspace
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Se conserva y envía en su formato original: PDF, Word, Excel, PowerPoint, CSV, TXT,
              MD, HTML, JSON, XML, RTF, ODT, ODS, ODP o EPUB.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={uploadName}
              onChange={(e) => onUploadNameChange(e.target.value)}
              placeholder="Nombre visible (opcional)"
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div
              aria-label="Workspaces destino"
              className="max-h-28 overflow-y-auto rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {workspaces.length === 0 ? (
                <span className="text-xs text-slate-500">Sin workspaces disponibles</span>
              ) : (
                workspaces.map((ws) => (
                  <label key={ws.id} className="flex items-center gap-2 py-1">
                    <input
                      type="checkbox"
                      checked={uploadWorkspaceIds.includes(ws.id)}
                      onChange={(e) => onToggleWorkspaceId(ws.id, e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#0F62AC]"
                    />
                    <span className="truncate">
                      {ws.name} ({ws.slug})
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.html,.htm,.json,.xml,.rtf,.odt,.ods,.odp,.epub"
              className="hidden"
              onChange={(e) => onUploadDocument(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D] disabled:opacity-50"
            >
              {uploading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploading ? 'Subiendo archivo original...' : 'Subir archivo permanente'}
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-end gap-2 border-t border-[#D8E0EA] pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0 dark:border-slate-800">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => onImportCsv(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            disabled={importingCsv}
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#0F62AC] bg-white px-3.5 py-2 text-xs font-bold text-[#0F62AC] hover:bg-[#0F62AC]/5 disabled:opacity-50 dark:border-[#3C8CDC] dark:bg-transparent dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC]/10"
          >
            {importingCsv ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            {importingCsv ? 'Importando CSV...' : 'Importar bibliografía (CSV)'}
          </button>
          <button
            type="button"
            disabled={syncing || documents.length === 0}
            onClick={onSyncAll}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#D8E0EA] bg-[#F5F7FA] px-3.5 py-2 text-xs font-bold text-[#002E6D] hover:bg-slate-200/70 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {syncing ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {syncing ? 'Sincronizando...' : 'Sincronizar todo con AnythingLLM'}
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
        <h2 className="mb-4 text-lg font-bold text-[#002E6D] dark:text-white">
          Documentos cargados ({documents.length})
        </h2>
        {documents.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#CCCCCC] p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No hay documentos cargados todavía.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[#D8E0EA] dark:border-slate-800">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead className="bg-[#F5F7FA] text-xs font-bold uppercase tracking-wide text-[#002E6D] dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Workspace</th>
                  <th className="px-4 py-3">AnythingLLM</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E0EA] dark:divide-slate-800">
                {documents.map((doc) => {
                  const isTemp = doc.scope === 'temporary';
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#002E6D] dark:text-white">
                          {doc.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {doc.sourceKind ?? 'DOC'}
                          </span>
                          <span>{doc.originalFilename}</span>
                          <span>· {formatBytes(doc.fileSizeBytes)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <DocumentScopeBadge
                          isTemporary={isTemp}
                          label={isTemp ? 'Temporal (chat)' : 'Permanente'}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            doc.status === 'ready'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : doc.status === 'failed' || doc.status === 'needs_ocr'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {doc.status === 'ready'
                            ? 'Listo'
                            : doc.status === 'needs_ocr'
                              ? 'Requiere OCR'
                              : doc.status === 'failed'
                                ? 'Error'
                                : 'Procesando'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {isTemp
                          ? 'Solo sesión de chat'
                          : doc.workspaceIds?.length
                            ? doc.workspaceIds
                                .map((workspaceId) => workspaceMap.get(workspaceId) ?? 'Desconocido')
                                .join(', ')
                            : doc.workspaceId
                              ? workspaceMap.get(doc.workspaceId) ?? 'Desconocido'
                              : 'Sin asignar'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {doc.anythingLLMDocPath?.includes(`consulta-documental-${doc.id}.txt`) ? (
                          <span
                            title="Este registro antiguo quedó como TXT en AnythingLLM. Vuelve a subir el archivo original para reemplazarlo por completo."
                            className="font-semibold text-amber-700 dark:text-amber-400"
                          >
                            TXT antiguo · Resubir original
                          </span>
                        ) : isTemp ? (
                          doc.anythingLLMDocPath && !doc.anythingLLMSyncError ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              En workspace (temporal{doc.anythingLLMPinned ? ' · fijado' : ''})
                            </span>
                          ) : doc.anythingLLMSyncError ? (
                            <span
                              title={doc.anythingLLMSyncError}
                              className="font-semibold text-amber-700 dark:text-amber-400"
                            >
                              Pendiente de adherir
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              Se adherirá al consultar
                            </span>
                          )
                        ) : doc.anythingLLMSyncedAt && !doc.anythingLLMSyncError ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Sincronizado{doc.anythingLLMPinned ? ' · fijado' : ''}
                          </span>
                        ) : doc.anythingLLMSyncError ? (
                          <span
                            title={doc.anythingLLMSyncError}
                            className="font-semibold text-red-700 dark:text-red-400"
                          >
                            Pendiente ({doc.anythingLLMSyncError.slice(0, 36)}
                            {doc.anythingLLMSyncError.length > 36 ? '...' : ''})
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">No enviado</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteDocId === doc.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onRequestDelete(null)}
                              className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => onConfirmDelete(doc.id)}
                              className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Confirmar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRequestDelete(doc.id)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
