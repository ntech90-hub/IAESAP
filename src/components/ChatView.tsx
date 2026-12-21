import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { AddSourceModal } from './AddSourceModal';
import { SourceViewerPanel, type ViewerTarget } from './SourceViewerPanel';
import { ChatSidebar, type SidebarTab } from './chat/ChatSidebar';
import { ChatHeader } from './chat/ChatHeader';
import { ChatEmptyState } from './chat/ChatEmptyState';
import { ChatMessageList } from './chat/ChatMessageList';
import { ChatComposer } from './chat/ChatComposer';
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
        ? 'Consultando el workspace y las fuentes locales seleccionadas...'
        : 'Consultando las fuentes del workspace de AnythingLLM...',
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

  const activeTitle =
    conversations.find((c) => c.id === activeId)?.title ?? 'Nueva conversación';

  return (
    <div className="flex h-screen overflow-hidden bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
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

      <ChatSidebar
        user={user}
        open={sidebarOpen}
        activeTab={sidebarTab}
        documents={documents}
        selectedDocIds={selectedDocIds}
        conversations={conversations}
        activeConversationId={activeId}
        onClose={() => setSidebarOpen(false)}
        onTabChange={setSidebarTab}
        onOpenAddSource={() => setAddSourceOpen(true)}
        onToggleSource={toggleSourceSelection}
        onSelectAllSources={handleSelectAllSources}
        onInspectDocument={(doc) =>
          setViewerTarget({ kind: 'document', documentId: doc.id, documentName: doc.name })
        }
        onDeleteSource={(doc) => void handleDeleteSource(doc)}
        onNewConversation={() => void handleNewConversation()}
        onSelectConversation={(id) => void selectConversation(id)}
        onDeleteConversation={(id) => void handleDeleteConversation(id)}
        onOpenAdmin={onOpenAdmin}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          title={activeTitle}
          selectedCount={selectedDocIds.length}
          totalCount={documents.length}
          darkMode={darkMode}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewConversation={() => void handleNewConversation()}
          onToggleTheme={onToggleTheme}
        />

        <main aria-live="polite" className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {reusedNotice && messages.length === 0 && (
              <div className="rounded-md border border-[#D8E0EA] bg-white px-4 py-3 text-sm text-[#333333] dark:border-slate-800 dark:bg-[#0F2038] dark:text-slate-300">
                Reconocimos tu documento registrado. Se inició una nueva sesión de consulta.
              </div>
            )}

            {messages.length === 0 && !isStreaming && (
              <ChatEmptyState onSelectPrompt={(prompt) => void handleSend(prompt)} />
            )}

            <ChatMessageList
              messages={messages}
              isStreaming={isStreaming}
              streamingContent={streamingContent}
              streamingSources={streamingSources}
              statusMessage={statusMessage}
              errorMsg={errorMsg}
              copiedId={copiedId}
              bottomRef={bottomRef}
              onSelectCitation={(index, citation) =>
                setViewerTarget({ kind: 'citation', index, citation })
              }
              onCopy={(id, text) => void handleCopy(id, text)}
            />
          </div>
        </main>

        <ChatComposer
          value={input}
          selectedCount={selectedDocIds.length}
          isStreaming={isStreaming}
          onChange={setInput}
          onSend={() => void handleSend()}
          onStop={stopGeneration}
        />
      </div>

      <SourceViewerPanel
        target={viewerTarget}
        onClose={() => setViewerTarget(null)}
        onInspectDocument={(documentId, documentName) =>
          setViewerTarget({ kind: 'document', documentId, documentName })
        }
      />

      <AddSourceModal
        open={addSourceOpen}
        conversationId={activeId}
        onClose={() => setAddSourceOpen(false)}
        onAdded={handleSourceAdded}
      />
    </div>
  );
}
