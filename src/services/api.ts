import type {
  AdminDocument,
  AdminProfile,
  AdminWorkspace,
  AuditLogItem,
  AnythingLLMSyncResult,
  ChatMessage,
  ConversationItem,
  DocumentChunkItem,
  PublicWorkspace,
  ReadyDocument,
  SourceCitation,
  UserProfile,
} from '../types';
import type { RegistrationFormValues } from '../schemas/registration';
import { secureLocalStorage, secureSessionStorage } from './secureStorage';

const LEGACY_USER_TOKEN_KEY = 'cd_user_token';
const LEGACY_ADMIN_TOKEN_KEY = 'cd_admin_token';
const LEGACY_SENSITIVE_KEYS = [LEGACY_USER_TOKEN_KEY, LEGACY_ADMIN_TOKEN_KEY];
const HAS_REGISTERED_FLAG_KEY = 'cd_has_registered';

// Tokens live strictly in JS memory; persistence across reloads uses HttpOnly session cookies.
let inMemoryUserToken: string | null = null;
let inMemoryAdminToken: string | null = null;
let cachedHasRegistered = false;

function clearLegacyTokenStorage() {
  secureLocalStorage.purgePlaintextKeys(LEGACY_SENSITIVE_KEYS);
  secureSessionStorage.purgePlaintextKeys(LEGACY_SENSITIVE_KEYS);
}

clearLegacyTokenStorage();
void secureLocalStorage.getItem(HAS_REGISTERED_FLAG_KEY).then((val) => {
  cachedHasRegistered = val === '1';
});

function markUserRegistered() {
  cachedHasRegistered = true;
  void secureLocalStorage.setItem(HAS_REGISTERED_FLAG_KEY, '1');
}

function getAuthHeaders(kind: 'user' | 'admin' | 'none' = 'none'): HeadersInit {
  const token =
    kind === 'user'
      ? inMemoryUserToken
      : kind === 'admin'
        ? inMemoryAdminToken
        : null;
  return {
    'X-Requested-With': 'fetch',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  authKind: 'user' | 'admin' | 'none' = 'none',
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...getAuthHeaders(authKind),
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = 'Ocurrió un error al comunicarse con el servidor.';
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // mantener mensaje amigable por defecto
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return res.json() as Promise<T>;
}

export const api = {
  hasSavedRegistration: (): boolean => cachedHasRegistered,

  loadSavedRegistration: async (): Promise<boolean> => {
    const val = await secureLocalStorage.getItem(HAS_REGISTERED_FLAG_KEY);
    cachedHasRegistered = val === '1';
    return cachedHasRegistered;
  },

  getEntities: (q: string) =>
    requestJson<{ entities: string[] }>(`/api/entities?q=${encodeURIComponent(q)}`),

  getPublicWorkspaces: () =>
    requestJson<{ workspaces: PublicWorkspace[] }>('/api/workspaces'),

  registerUser: async (values: Omit<RegistrationFormValues, 'preparedQuestion'>) => {
    const data = await requestJson<{
      user: UserProfile;
      reused: boolean;
      conversation: ConversationItem;
      token: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    inMemoryUserToken = data.token;
    markUserRegistered();
    return data;
  },

  loginUser: async (values: { email: string; phone: string; documentNumber: string }) => {
    const data = await requestJson<{
      user: UserProfile;
      reused: boolean;
      conversation: ConversationItem;
      token: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    inMemoryUserToken = data.token;
    markUserRegistered();
    return data;
  },

  getCurrentUser: () => requestJson<{ user: UserProfile }>('/api/auth/me', {}, 'user'),

  logoutUser: async () => {
    await requestJson('/api/auth/logout', { method: 'POST' }, 'user').catch(() => {});
    inMemoryUserToken = null;
    secureSessionStorage.clear();
    clearLegacyTokenStorage();
  },

  getReadyDocuments: (conversationId?: string) => {
    const query = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : '';
    return requestJson<{ documents: ReadyDocument[] }>(`/api/documents${query}`, {}, 'user');
  },

  getDocumentChunks: (documentId: string) =>
    requestJson<{ document: ReadyDocument; chunks: DocumentChunkItem[] }>(
      `/api/documents/${documentId}/chunks`,
      {},
      'user',
    ),

  uploadSource: (file: File, name: string, citationReference: string, conversationId?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (name.trim()) formData.append('name', name.trim());
    if (citationReference.trim()) formData.append('citationReference', citationReference.trim());
    if (conversationId) formData.append('conversationId', conversationId);
    return requestJson<{ document: ReadyDocument; sync: AnythingLLMSyncResult }>(
      '/api/sources/upload',
      { method: 'POST', body: formData },
      'user',
    );
  },

  addReferenceSource: (payload: {
    title: string;
    citationReference: string;
    content: string;
    conversationId?: string;
  }) =>
    requestJson<{ document: ReadyDocument; sync: AnythingLLMSyncResult }>(
      '/api/sources/reference',
      { method: 'POST', body: JSON.stringify(payload) },
      'user',
    ),

  deleteSource: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/sources/${id}`, { method: 'DELETE' }, 'user'),

  getConversations: () =>
    requestJson<{ conversations: ConversationItem[] }>('/api/conversations', {}, 'user'),

  createConversation: (title = 'Nueva conversación') =>
    requestJson<{ conversation: ConversationItem }>(
      '/api/conversations',
      { method: 'POST', body: JSON.stringify({ title }) },
      'user',
    ),

  deleteConversation: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' }, 'user'),

  getMessages: (conversationId: string) =>
    requestJson<{ conversation: ConversationItem; messages: ChatMessage[] }>(
      `/api/conversations/${conversationId}/messages`,
      {},
      'user',
    ),

  streamMessage: async (
    conversationId: string,
    content: string,
    signal: AbortSignal,
    handlers: {
      onUserMessage: (msg: ChatMessage) => void;
      onStatus: (status: string) => void;
      onSources: (sources: SourceCitation[]) => void;
      onDelta: (delta: string) => void;
      onDone: (msg: ChatMessage) => void;
      onError: (msg: string) => void;
    },
    documentIds?: string[],
  ) => {
    const res = await fetch(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders('user'),
      },
      body: JSON.stringify({ content, documentIds }),
      signal,
    });

    if (!res.ok || !res.body) {
      let msg = 'No fue posible enviar la consulta.';
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // noop
      }
      handlers.onError(msg);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataLine = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        try {
          const payload = JSON.parse(dataLine) as Record<string, unknown>;
          if (eventName === 'userMessage' && payload.message) {
            handlers.onUserMessage(payload.message as ChatMessage);
          } else if (eventName === 'status' && typeof payload.message === 'string') {
            handlers.onStatus(payload.message);
          } else if (eventName === 'sources' && Array.isArray(payload.sources)) {
            handlers.onSources(payload.sources as SourceCitation[]);
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            handlers.onDelta(payload.text);
          } else if (eventName === 'done' && payload.message) {
            handlers.onDone(payload.message as ChatMessage);
          } else if (eventName === 'error' && typeof payload.message === 'string') {
            handlers.onError(payload.message);
          }
        } catch {
          // ignorar línea malformada
        }
      }
    }
  },

  // Admin
  adminLogin: async (email: string, password: string) => {
    const data = await requestJson<{ admin: AdminProfile; token: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    inMemoryAdminToken = data.token;
    return data;
  },

  getAdminMe: () => requestJson<{ admin: AdminProfile }>('/api/admin/me', {}, 'admin'),

  adminLogout: async () => {
    await requestJson('/api/admin/logout', { method: 'POST' }, 'admin').catch(() => {});
    inMemoryAdminToken = null;
    secureSessionStorage.clear();
    clearLegacyTokenStorage();
  },

  getAdminDocuments: () =>
    requestJson<{ documents: AdminDocument[] }>('/api/admin/documents', {}, 'admin'),

  getAdminWorkspaces: () =>
    requestJson<{ workspaces: AdminWorkspace[] }>('/api/admin/workspaces', {}, 'admin'),

  createAdminWorkspace: (payload: { name: string; description?: string }) =>
    requestJson<{ workspace: AdminWorkspace }>(
      '/api/admin/workspaces',
      { method: 'POST', body: JSON.stringify(payload) },
      'admin',
    ),

  deleteAdminWorkspace: (workspaceId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/workspaces/${encodeURIComponent(workspaceId)}`,
      { method: 'DELETE' },
      'admin',
    ),

  assignDocumentsToWorkspace: (workspaceId: string, documentIds: string[]) =>
    requestJson<{
      workspace: AdminWorkspace;
      assignedIds: string[];
      sync: AnythingLLMSyncResult;
    }>(
      `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/documents`,
      { method: 'POST', body: JSON.stringify({ documentIds }) },
      'admin',
    ),

  syncDocumentsToAnythingLLM: () =>
    requestJson<{ sync: AnythingLLMSyncResult }>(
      '/api/admin/documents/sync-anythingllm',
      { method: 'POST' },
      'admin',
    ),

  importBibliographyCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson<{
      imported: number;
      skipped: number;
      names: string[];
      sync: AnythingLLMSyncResult;
    }>(
      '/api/admin/bibliography/import',
      { method: 'POST', body: formData },
      'admin',
    );
  },

  uploadDocument: (file: File, name: string, workspaceIdOrIds?: string | string[]) => {
    const formData = new FormData();
    formData.append('file', file);
    if (name.trim()) formData.append('name', name.trim());
    const workspaceIds = Array.isArray(workspaceIdOrIds)
      ? workspaceIdOrIds
      : (workspaceIdOrIds?.trim() ? [workspaceIdOrIds.trim()] : []);
    for (const workspaceId of workspaceIds) {
      formData.append('workspaceIds', workspaceId);
    }
    return requestJson<{ document: AdminDocument; sync: AnythingLLMSyncResult }>(
      '/api/admin/documents',
      { method: 'POST', body: formData },
      'admin',
    );
  },

  deleteDocument: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/documents/${id}`, { method: 'DELETE' }, 'admin'),

  getAdminUsers: () => requestJson<{ users: UserProfile[] }>('/api/admin/users', {}, 'admin'),

  getAdminAuditLogs: () =>
    requestJson<{ logs: AuditLogItem[] }>('/api/admin/audit-logs', {}, 'admin'),

  downloadExport: async (format: 'csv' | 'json') => {
    const res = await fetch(`/api/admin/export?format=${format}`, {
      credentials: 'include',
      headers: getAuthHeaders('admin'),
    });
    if (!res.ok) throw new Error('No fue posible exportar las conversaciones.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conversaciones-auditoria.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
