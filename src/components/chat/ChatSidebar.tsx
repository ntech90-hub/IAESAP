import {
  BookMarked,
  Eye,
  FileText,
  Library,
  LogOut,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { EsapLogo } from '../EsapLogo';
import { DocumentScopeBadge } from '../ui/DocumentScopeBadge';
import type { ConversationItem, ReadyDocument, UserProfile } from '../../types';

export type SidebarTab = 'sources' | 'history';

interface ChatSidebarProps {
  user: UserProfile;
  open: boolean;
  activeTab: SidebarTab;
  documents: ReadyDocument[];
  selectedDocIds: string[];
  conversations: ConversationItem[];
  activeConversationId: string | null;
  onClose: () => void;
  onTabChange: (tab: SidebarTab) => void;
  onOpenAddSource: () => void;
  onToggleSource: (id: string) => void;
  onSelectAllSources: () => void;
  onInspectDocument: (doc: ReadyDocument) => void;
  onDeleteSource: (doc: ReadyDocument) => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export function ChatSidebar({
  user,
  open,
  activeTab,
  documents,
  selectedDocIds,
  conversations,
  activeConversationId,
  onClose,
  onTabChange,
  onOpenAddSource,
  onToggleSource,
  onSelectAllSources,
  onInspectDocument,
  onDeleteSource,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  onOpenAdmin,
  onLogout,
}: ChatSidebarProps) {
  const allSelected = documents.length > 0 && selectedDocIds.length === documents.length;

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex w-[min(20rem,88vw)] flex-col border-r border-[#D8E0EA] bg-white transition-transform lg:static lg:w-80 lg:translate-x-0 dark:border-slate-800 dark:bg-[#0F2038] ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#D8E0EA] px-4 dark:border-slate-800">
        <EsapLogo showVigilada size="sm" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar menú lateral"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-2 border-b border-[#D8E0EA] px-3 pt-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onTabChange('sources')}
          className={`inline-flex items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-bold transition-colors ${
            activeTab === 'sources'
              ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
              : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Library className="h-3.5 w-3.5" />
          Fuentes ({documents.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('history')}
          className={`inline-flex items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-bold transition-colors ${
            activeTab === 'history'
              ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
              : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Historial ({conversations.length})
        </button>
      </div>

      {activeTab === 'sources' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-3 p-4 pb-3">
            <button
              type="button"
              onClick={onOpenAddSource}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC]"
            >
              <Plus className="h-4 w-4" />
              Adjuntar fuente temporal
            </button>

            {documents.length > 0 && (
              <div className="flex items-center justify-between text-[11px] text-[#808080] dark:text-slate-400">
                <span className="tabular-nums font-medium">
                  {selectedDocIds.length} de {documents.length} activas
                </span>
                <button
                  type="button"
                  onClick={onSelectAllSources}
                  className="font-semibold text-[#0F62AC] hover:underline dark:text-[#69D4FF]"
                >
                  {allSelected ? 'Desmarcar todas' : 'Seleccionar todas'}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-4">
            <ul className="space-y-2">
              {documents.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                const isRef = doc.sourceKind === 'reference';
                const isTemp = doc.scope === 'temporary';
                const canDelete = isTemp && doc.uploadedBy === user.id;

                return (
                  <li
                    key={doc.id}
                    className={`group rounded-lg border p-2.5 transition-colors ${
                      checked
                        ? 'border-[#0F62AC]/35 bg-[#0F62AC]/[0.03] dark:border-[#3C8CDC]/40 dark:bg-[#0F62AC]/15'
                        : 'border-[#D8E0EA] bg-white opacity-75 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleSource(doc.id)}
                        aria-label={`Activar fuente ${doc.name}`}
                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onInspectDocument(doc)}
                          className="flex w-full items-start gap-1.5 text-left"
                        >
                          {isRef ? (
                            <BookMarked className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
                          ) : (
                            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
                          )}
                          <span className="line-clamp-2 text-xs font-semibold leading-snug text-[#002E6D] hover:underline dark:text-slate-100">
                            {doc.name}
                          </span>
                        </button>

                        {doc.citationReference && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#808080] dark:text-slate-400">
                            {doc.citationReference}
                          </p>
                        )}

                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#808080] dark:text-slate-500">
                          <span className="flex flex-wrap items-center gap-1.5 uppercase tracking-wide font-semibold">
                            <span>{doc.sourceKind ?? 'DOC'}</span>
                            <DocumentScopeBadge isTemporary={isTemp} size="xs" />
                            {doc.workspaceSynced && (
                              <span
                                title={
                                  doc.workspacePinned
                                    ? 'Adherido y fijado en el workspace para análisis completo'
                                    : 'Adherido en el workspace en formato original'
                                }
                                className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              >
                                {doc.workspacePinned ? 'Completo' : 'En workspace'}
                              </span>
                            )}
                            {!doc.workspaceSynced && doc.anythingLLMSyncError && (
                              <span
                                title={doc.anythingLLMSyncError}
                                className="rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-800 dark:bg-red-950/60 dark:text-red-300"
                              >
                                Respaldo local
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onInspectDocument(doc)}
                              title="Leer fragmentos"
                              className="rounded p-1 text-[#808080] hover:bg-slate-200/70 hover:text-[#0F62AC] dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDeleteSource(doc)}
                                title="Eliminar fuente agregada"
                                className="rounded p-1 text-[#808080] hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}

              {documents.length === 0 && (
                <li className="rounded-lg border border-dashed border-[#CCCCCC] p-4 text-center text-xs text-[#808080] dark:border-slate-700 dark:text-slate-400">
                  No hay fuentes locales adicionales. Las consultas usarán las fuentes del workspace
                  de AnythingLLM; puedes agregar PDFs o referencias opcionalmente.
                </li>
              )}
            </ul>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="p-4">
            <button
              type="button"
              onClick={onNewConversation}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC]"
            >
              <Plus className="h-4 w-4" />
              Nueva conversación
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-4">
            <ul className="space-y-1">
              {conversations.map((c) => {
                const active = c.id === activeConversationId;
                return (
                  <li key={c.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(c.id)}
                      className={`min-w-0 flex-1 truncate rounded-md px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? 'bg-slate-100 font-semibold text-[#002E6D] dark:bg-slate-800 dark:text-white'
                          : 'text-[#333333]/80 hover:bg-slate-50 hover:text-[#002E6D] dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white'
                      }`}
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(c.id)}
                      aria-label={`Eliminar conversación ${c.title}`}
                      className="rounded-md p-1.5 text-slate-400 opacity-0 transition-opacity hover:text-red-700 group-hover:opacity-100 focus:opacity-100 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <div className="border-t border-[#D8E0EA] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs dark:border-slate-800">
        <p className="truncate font-bold text-[#002E6D] dark:text-slate-100">{user.fullName}</p>
        <p className="mt-0.5 truncate text-[#808080] dark:text-slate-400">
          {user.entity} · {user.position}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="font-semibold text-[#0F62AC] underline-offset-2 hover:underline dark:text-[#69D4FF]"
          >
            Administración
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 text-[#808080] hover:text-red-700 dark:text-slate-300 dark:hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </div>
    </aside>
  );
}
