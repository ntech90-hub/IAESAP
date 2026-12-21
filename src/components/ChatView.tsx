import { useState, useEffect, useRef, type ReactNode } from 'react';
import {
  Plus,
  Send,
  Square,
  Copy,
  Check,
  Trash2,
  FileText,
  BookMarked,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  Eye,
  MessageSquare,
  Library,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { EsapLogo } from './EsapLogo';
import { AddSourceModal } from './AddSourceModal';
import { SourceViewerPanel, type ViewerTarget } from './SourceViewerPanel';
import type {
  AnythingLLMSyncResult,
  ChatMessage,
  ConversationItem,
  ReadyDocument,
  SourceCitation,
  UserProfile,
} from '../types';

interface ChatViewProps {
  user: UserProfile;
  initialConversationId?: string;
  initialPrompt?: string;
  reusedNotice?: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
}

const QUICK_ACTIONS = [
  {
    label: 'Resumir fuentes disponibles',
    prompt: 'Haz un resumen ejecutivo con las ideas principales de las fuentes disponibles y cita cada punto cuando haya referencias.',
  },
  {
    label: 'Puntos y normas clave',
    prompt: '¿Cuáles son los entregables, lineamientos o normas clave mencionados en las fuentes disponibles?',
  },
  {
    label: 'Preguntas de verificación',
    prompt: 'Genera preguntas de estudio y verificación basadas únicamente en las fuentes disponibles.',
  },
];

const EXAMPLE_PROMPTS = [
  '¿Los requisitos habilitantes (jurídicos, financieros, técnicos y de experiencia) son proporcionales al objeto y no restringen artificialmente la pluralidad de oferentes?',
  '¿La modalidad elegida (licitación pública, selección abreviada, mérito, mínima cuantía o contratación directa) corresponde legalmente al objeto y a la cuantía?',
  '¿Está claramente delimitada la frontera entre supervisión (entidad) e interventoría (cuando aplique por ley o complejidad) para evitar vacíos o coadministración?',
];

function stripReasoningText(content: string): string {
  let cleaned = content;
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*?<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*$/gi, '');
  cleaned = cleaned.replace(/<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  return cleaned.trim();
}

type SidebarTab = 'sources' | 'history';

/**
 * Renderiza texto de respuesta con formato básico (negritas **texto**) y citas
 * numéricas clicables estilo NotebookLM ([1], [2], etc.).
 */
function renderGroundedText(
  content: string,
  sources: SourceCitation[],
  onSelectCitation: (index: number, citation: SourceCitation) => void,
): ReactNode[] {
  content = stripReasoningText(content);
  const tokenRe = /(\[\d+\]|\*\*[^*]+\*\*)/g;
  const parts = content.split(tokenRe);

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

export function ChatView({
  user,
  initialConversationId,
  initialPrompt,
  reusedNotice,
  darkMode,
  onToggleTheme,
  onLogout,
  onOpenAdmin,
}: ChatViewProps) {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('sources');
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<ReadyDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<ViewerTarget>(null);

  const [input, setInput] = useState(initialPrompt ?? '');
  const [isStreaming, setIsStreaming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingSources, setStreamingSources] = useState<SourceCitation[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, statusMessage]);

  async function loadInitialData() {
    try {
      const convRes = await api.getConversations();
      setConversations(convRes.conversations);

      let targetId =
        initialConversationId && convRes.conversations.some((c) => c.id === initialConversationId)
          ? initialConversationId
          : convRes.conversations[0]?.id ?? null;

      if (!targetId) {
        const created = await api.createConversation('Nueva conversación');
        setConversations([created.conversation]);
        targetId = created.conversation.id;
        setMessages([]);
      } else {
        const msgRes = await api.getMessages(targetId);
        setMessages(msgRes.messages);
      }

      setActiveId(targetId);
      const docRes = await api.getReadyDocuments(targetId);
      setDocuments(docRes.documents);
      setSelectedDocIds(docRes.documents.map((d) => d.id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No fue posible cargar tus conversaciones.',
      );
    }
  }

  function toggleSourceSelection(id: string) {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleSelectAllSources() {
    if (selectedDocIds.length === documents.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(documents.map((d) => d.id));
    }
  }

  function handleSourceAdded(newDoc: ReadyDocument, _sync: AnythingLLMSyncResult) {
    setDocuments((prev) => [newDoc, ...prev]);
    setSelectedDocIds((prev) => [...prev, newDoc.id]);
    setViewerTarget({ kind: 'document', documentId: newDoc.id, documentName: newDoc.name });
    setErrorMsg(null);
  }

  async function handleDeleteSource(doc: ReadyDocument) {
    setErrorMsg(null);
    try {
      await api.deleteSource(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      setSelectedDocIds((prev) => prev.filter((id) => id !== doc.id));
      if (
        viewerTarget &&
        ((viewerTarget.kind === 'document' && viewerTarget.documentId === doc.id) ||
          (viewerTarget.kind === 'citation' && viewerTarget.citation.documentId === doc.id))
      ) {
        setViewerTarget(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar esta fuente.');
    }
  }

  async function selectConversation(id: string) {
    if (isStreaming) stopGeneration();
    setActiveId(id);
    setSidebarOpen(false);
    setErrorMsg(null);
    try {
      const [res, docRes] = await Promise.all([
        api.getMessages(id),
        api.getReadyDocuments(id),
      ]);
      setMessages(res.messages);
      setDocuments(docRes.documents);
      setSelectedDocIds(docRes.documents.map((d) => d.id));
    } catch {
      setErrorMsg('No se pudo cargar el historial de esta conversación.');
    }
  }

  async function handleNewConversation() {
    if (isStreaming) stopGeneration();
    try {
      const res = await api.createConversation('Nueva conversación');
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveId(res.conversation.id);
      setMessages([]);
      setSidebarOpen(false);
      setErrorMsg(null);
      const docRes = await api.getReadyDocuments(res.conversation.id);
      setDocuments(docRes.documents);
      setSelectedDocIds(docRes.documents.map((d) => d.id));
    } catch {
      setErrorMsg('No fue posible crear una nueva conversación.');
    }
  }

  async function handleDeleteConversation(id: string) {
    try {
      await api.deleteConversation(id);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeId === id) {
        if (remaining.length > 0) {
          await selectConversation(remaining[0].id);
        } else {
          await handleNewConversation();
        }
      }
    } catch {
      setErrorMsg('No se pudo eliminar la conversación.');
    }
  }

  function stopGeneration() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (streamingContent.trim() && activeId) {
      setMessages((prev) => [
        ...prev,
        {
          id: `stopped-${Date.now()}`,
          conversationId: activeId,
          role: 'assistant',
          content: streamingContent.trim() + '\n\n(Respuesta detenida por el usuario.)',
          sources: streamingSources,
          createdAt: new Date().toISOString(),
        },
      ]);
    }
    setIsStreaming(false);
    setStatusMessage(null);
    setStreamingContent('');
    setStreamingSources([]);
  }

  async function handleSend(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || !activeId || isStreaming) return;

    setInput('');
    setErrorMsg(null);
    setIsStreaming(true);
    setStatusMessage(
      selectedDocIds.length > 0
        ? 'Consultando las fuentes locales seleccionadas...'
        : 'Consultando las fuentes...',
    );
    setStreamingContent('');
    setStreamingSources([]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.streamMessage(
        activeId,
        content,
        controller.signal,
        {
          onUserMessage: (msg) => {
            setMessages((prev) => [...prev, msg]);
          },
          onStatus: (status) => {
            setStatusMessage(status);
          },
          onSources: (sources) => {
            setStreamingSources(sources);
          },
          onDelta: (delta) => {
            setStreamingContent((prev) => prev + delta);
          },
          onDone: (assistantMsg) => {
            setMessages((prev) => [...prev, assistantMsg]);
            setIsStreaming(false);
            setStatusMessage(null);
            setStreamingContent('');
            setStreamingSources([]);
            api.getConversations().then((res) => setConversations(res.conversations)).catch(() => {});
          },
          onError: (friendly) => {
            setErrorMsg(friendly);
            setIsStreaming(false);
            setStatusMessage(null);
            setStreamingContent('');
            setStreamingSources([]);
          },
        },
        selectedDocIds,
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        setErrorMsg(
          err instanceof Error ? err.message : 'No fue posible obtener la respuesta.',
        );
      }
      setIsStreaming(false);
      setStatusMessage(null);
      setStreamingContent('');
    } finally {
      abortRef.current = null;
    }
  }

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignorar si clipboard no está permitido
    }
  }

  const allSelected = documents.length > 0 && selectedDocIds.length === documents.length;

  return (
    <div className="flex h-screen overflow-hidden bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      {/* Backdrop móvil */}
      {(sidebarOpen || viewerTarget) && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => {
            setSidebarOpen(false);
            setViewerTarget(null);
          }}
          aria-hidden="true"
        />
      )}

      {/* Columna izquierda: Fuentes (estilo NotebookLM) + Historial */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-80 flex-col border-r border-[#D8E0EA] bg-white transition-transform lg:static lg:translate-x-0 dark:border-slate-800 dark:bg-[#0F2038] ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#D8E0EA] px-4 dark:border-slate-800">
          <EsapLogo showVigilada size="sm" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú lateral"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selector de pestañas Fuentes / Historial */}
        <div className="grid grid-cols-2 border-b border-[#D8E0EA] px-3 pt-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSidebarTab('sources')}
            className={`inline-flex items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-bold transition-colors ${
              sidebarTab === 'sources'
                ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Library className="h-3.5 w-3.5" />
            Fuentes ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('history')}
            className={`inline-flex items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-bold transition-colors ${
              sidebarTab === 'history'
                ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                : 'border-transparent text-[#808080] hover:text-[#333333] dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Historial ({conversations.length})
          </button>
        </div>

        {sidebarTab === 'sources' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="space-y-3 p-4 pb-3">
              <button
                type="button"
                onClick={() => setAddSourceOpen(true)}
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
                    onClick={handleSelectAllSources}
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
                          onChange={() => toggleSourceSelection(doc.id)}
                          aria-label={`Activar fuente ${doc.name}`}
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                        />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              setViewerTarget({
                                kind: 'document',
                                documentId: doc.id,
                                documentName: doc.name,
                              })
                            }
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
                              <span
                                className={
                                  isTemp
                                    ? 'rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'rounded bg-[#0F62AC]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]'
                                }
                              >
                                {isTemp ? 'Temporal' : 'Permanente'}
                              </span>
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
                                onClick={() =>
                                  setViewerTarget({
                                    kind: 'document',
                                    documentId: doc.id,
                                    documentName: doc.name,
                                  })
                                }
                                title="Leer fragmentos"
                                className="rounded p-1 text-[#808080] hover:bg-slate-200/70 hover:text-[#0F62AC] dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSource(doc)}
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
                    No hay fuentes locales adicionales. Las consultas usarán las fuentes del workspace de AnythingLLM; puedes agregar PDFs o referencias opcionalmente.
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
                onClick={handleNewConversation}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC]"
              >
                <Plus className="h-4 w-4" />
                Nueva conversación
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <ul className="space-y-1">
                {conversations.map((c) => {
                  const active = c.id === activeId;
                  return (
                    <li key={c.id} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => selectConversation(c.id)}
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
                        onClick={() => handleDeleteConversation(c.id)}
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

        {/* Perfil del usuario */}
        <div className="border-t border-[#D8E0EA] p-4 text-xs dark:border-slate-800">
          <p className="truncate font-bold text-[#002E6D] dark:text-slate-100">
            {user.fullName}
          </p>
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

      {/* Columna central: Chat fundamentado en fuentes */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#D8E0EA] bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#0F2038]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir fuentes e historial"
              className="rounded-md p-2 text-[#333333] hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#002E6D] dark:text-white">
                {conversations.find((c) => c.id === activeId)?.title ?? 'Nueva conversación'}
              </p>
              <p className="truncate text-[11px] font-medium text-[#808080] tabular-nums dark:text-slate-400">
                {selectedDocIds.length > 0
                  ? `Workspace + ${selectedDocIds.length} de ${documents.length} fuentes locales`
                  : 'Fuentes del workspace AnythingLLM · fuentes locales opcionales'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewConversation}
              title="Nueva conversación"
              className="hidden rounded-md border border-[#D8E0EA] px-3 py-1.5 text-xs font-semibold text-[#002E6D] transition-colors hover:bg-slate-50 sm:inline-flex sm:items-center sm:gap-1.5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo chat
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="rounded-md p-2 text-[#333333] transition-colors hover:bg-slate-100 hover:text-[#0F62AC] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main aria-live="polite" className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {reusedNotice && messages.length === 0 && (
              <div className="rounded-md border border-[#D8E0EA] bg-white px-4 py-3 text-sm text-[#333333] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-300">
                Reconocimos tu documento registrado. Se inició una nueva sesión de consulta.
              </div>
            )}

            {messages.length === 0 && !isStreaming && (
              <div className="py-8">
                <p className="text-xs font-bold tracking-wide text-[#0F62AC] uppercase dark:text-[#69D4FF]">
                  Cuaderno de consulta documental
                </p>
                <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#002E6D] sm:text-3xl dark:text-white">
                  Pregunta solo sobre tus PDF y referencias
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#333333]/80 dark:text-slate-300">
                  Activa o desactiva fuentes en el panel izquierdo. Cada respuesta incluye citas
                  numéricas clicables (<span className="font-bold text-[#0F62AC] dark:text-[#69D4FF]">[1]</span>) para
                  verificar el fragmento literal y la referencia bibliográfica exacta.
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  {QUICK_ACTIONS.map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() => handleSend(action.prompt)}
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
                      onClick={() => handleSend(prompt)}
                      className="rounded-lg border border-[#D8E0EA] bg-white p-3.5 text-left text-sm leading-snug text-[#333333] transition-colors hover:border-[#0F62AC] hover:text-[#002E6D] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-300 dark:hover:border-[#3C8CDC] dark:hover:text-white"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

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
                      ? renderGroundedText(msg.content, msg.sources, (num, citation) =>
                          setViewerTarget({ kind: 'citation', index: num, citation }),
                        )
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
                              onClick={() =>
                                setViewerTarget({
                                  kind: 'citation',
                                  index: idx + 1,
                                  citation: src,
                                })
                              }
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
                          onClick={() => handleCopy(msg.id, msg.content)}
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
                      {renderGroundedText(streamingContent, streamingSources, (num, citation) =>
                        setViewerTarget({ kind: 'citation', index: num, citation }),
                      )}
                    </div>
                  ) : (
                    <p className="text-[#808080] dark:text-slate-400">
                      {statusMessage ?? 'Escribiendo...'}
                    </p>
                  )}
                </div>
              </article>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </main>

        <footer className="border-t border-[#D8E0EA] bg-white px-4 py-3.5 sm:px-8 dark:border-slate-800 dark:bg-[#0F2038]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="mx-auto flex max-w-3xl items-end gap-3"
          >
            <label htmlFor="chat-input" className="sr-only">
              Escribe tu consulta sobre las fuentes del workspace y las fuentes locales adicionales
            </label>
            <textarea
              id="chat-input"
              rows={2}
              disabled={isStreaming}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                selectedDocIds.length === 0
                  ? 'Pregunta a las fuentes del workspace de AnythingLLM...'
                  : `Pregunta sobre el workspace y las ${selectedDocIds.length} fuentes locales seleccionadas...`
              }
              className="flex-1 resize-none rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-[#333333] transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Square className="h-3.5 w-3.5" />
                Detener
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-[#0F62AC] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                Enviar
              </button>
            )}
          </form>
        </footer>
      </div>

      {/* Columna derecha: Visor de cita / fuente (estilo NotebookLM) */}
      <SourceViewerPanel
        target={viewerTarget}
        onClose={() => setViewerTarget(null)}
        onInspectDocument={(documentId, documentName) =>
          setViewerTarget({ kind: 'document', documentId, documentName })
        }
      />

      {/* Modal para adjuntar archivo o referencia TEMPORAL al chat */}
      <AddSourceModal
        open={addSourceOpen}
        conversationId={activeId}
        onClose={() => setAddSourceOpen(false)}
        onAdded={handleSourceAdded}
      />
    </div>
  );
}
