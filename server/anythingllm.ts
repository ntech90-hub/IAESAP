import { config } from './config.ts';
import { store } from './store.ts';
import type { DocumentRecord } from './types.ts';

interface WorkspaceDocument {
  filename?: string;
  docpath?: string;
}

interface UploadedDocument {
  location?: string;
}

interface AnythingLLMWorkspace {
  slug: string;
  name?: string;
}

interface SyncError {
  documentId: string;
  name: string;
  error: string;
}

export interface SyncDocumentsResult {
  total: number;
  synced: number;
  failed: number;
  errors: SyncError[];
}

function anythingLLMRoot(): string {
  return config.anythingLLM.baseUrl.replace(/\/api(?:\/v1)?$/i, '');
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error desconocido de AnythingLLM.';
}

async function responseJson<T>(response: Response): Promise<T> {
  const body = await response.text();
  let parsed: unknown;
  try {
    parsed = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(`AnythingLLM devolvió una respuesta inválida (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const detail =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed
        ? String(parsed.error)
        : body.slice(0, 300);
    throw new Error(`AnythingLLM HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }

  return parsed as T;
}

async function fetchAnythingLLM(path: string, init: RequestInit = {}): Promise<Response> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey) {
    throw new Error('Falta configurar la URL o la API Key de AnythingLLM en el servidor.');
  }

  const controller = new AbortController();
  const timeoutMs = path.endsWith('/update-embeddings') ? 10 * 60 * 1000 : 120 * 1000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${anythingLLMRoot()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.anythingLLM.apiKey}`,
        ...init.headers,
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function createAnythingLLMWorkspace(name: string): Promise<AnythingLLMWorkspace> {
  const response = await fetchAnythingLLM('/api/v1/workspace/new', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const result = await responseJson<{ workspace?: { slug?: string; name?: string } }>(response);
  const slug = result.workspace?.slug?.trim();
  if (!slug) {
    throw new Error('AnythingLLM no devolvió el identificador del workspace creado.');
  }
  return { slug, name: result.workspace?.name };
}

function makeDocumentText(document: DocumentRecord): string {
  const chunks = store.getChunksByDocumentId(document.id);
  if (chunks.length === 0) {
    throw new Error('El documento no tiene fragmentos locales para sincronizar.');
  }

  const header = [
    `Título: ${document.name}`,
    `Archivo original: ${document.originalFilename}`,
    document.citationReference ? `Referencia: ${document.citationReference}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = chunks
    .map((chunk) => {
      const location = [
        `Fragmento ${chunk.chunkIndex + 1}`,
        chunk.page ? `página ${chunk.page}` : '',
        chunk.section ?? '',
      ]
        .filter(Boolean)
        .join(' | ');
      return `\n[${location}]\n${chunk.content}`;
    })
    .join('\n');

  return `${header}\n${body}`;
}

function getStableFilename(document: DocumentRecord): string {
  return `consulta-documental-${document.id}.txt`;
}

function getMatchingPath(documents: WorkspaceDocument[], stableFilename: string): string | null {
  for (const document of documents) {
    const path = document.docpath;
    if (path && (document.filename?.startsWith(stableFilename) || path.includes(stableFilename))) {
      return path;
    }
  }
  return null;
}

async function uploadDocument(document: DocumentRecord): Promise<string> {
  const form = new FormData();
  const filename = getStableFilename(document);
  form.append('file', new Blob([makeDocumentText(document)], { type: 'text/plain' }), filename);

  const response = await fetchAnythingLLM('/api/v1/document/upload', {
    method: 'POST',
    body: form,
  });
  const result = await responseJson<{
    documents?: UploadedDocument[];
    success?: boolean;
    error?: string | null;
  }>(response);
  const location = result.documents?.find((item) => typeof item.location === 'string')?.location;
  if (!location) {
    throw new Error(result.error || 'AnythingLLM no devolvió la ruta del documento cargado.');
  }
  return location;
}

async function syncBatch(documents: DocumentRecord[], slug: string): Promise<SyncDocumentsResult> {
  const errors: SyncError[] = [];
  if (documents.length === 0) {
    return { total: 0, synced: 0, failed: 0, errors };
  }

  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey) {
    const error = 'Falta configurar AnythingLLM en el servidor.';
    for (const document of documents) {
      store.updateDocument(document.id, { anythingLLMSyncError: error });
      errors.push({ documentId: document.id, name: document.name, error });
    }
    return { total: documents.length, synced: 0, failed: documents.length, errors };
  }

  let workspaceDocuments: WorkspaceDocument[];
  try {
    const response = await fetchAnythingLLM(`/api/v1/workspace/${encodeURIComponent(slug)}`);
    const result = await responseJson<{
      workspace?: { documents?: WorkspaceDocument[] } | Array<{ documents?: WorkspaceDocument[] }>;
    }>(response);
    const workspace = Array.isArray(result.workspace) ? result.workspace[0] : result.workspace;
    if (!workspace) throw new Error(`No se encontró el workspace "${slug}" en AnythingLLM.`);
    workspaceDocuments = workspace.documents ?? [];
  } catch (error) {
    const message = toErrorMessage(error);
    console.error('[anythingllm/sync] No se pudo consultar el workspace:', message);
    for (const document of documents) {
      store.updateDocument(document.id, { anythingLLMSyncError: message });
      errors.push({ documentId: document.id, name: document.name, error: message });
    }
    return { total: documents.length, synced: 0, failed: documents.length, errors };
  }

  const pendingIndex = new Map<string, DocumentRecord>();
  const indexedPaths = new Set(workspaceDocuments.map((document) => document.docpath).filter(
    (docpath): docpath is string => Boolean(docpath),
  ));
  let cursor = 0;
  const concurrency = Math.min(3, documents.length);
  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < documents.length) {
      const index = cursor++;
      const document = documents[index];
      const stableFilename = getStableFilename(document);
      try {
        const existingPath = getMatchingPath(workspaceDocuments, stableFilename);
        const path = existingPath ?? document.anythingLLMDocPath ?? (await uploadDocument(document));
        if (indexedPaths.has(path)) {
          store.updateDocument(document.id, {
            anythingLLMDocPath: path,
            anythingLLMSyncedAt: new Date().toISOString(),
            anythingLLMSyncError: null,
          });
        } else {
          pendingIndex.set(path, document);
          store.updateDocument(document.id, {
            anythingLLMDocPath: path,
            anythingLLMSyncError: null,
          });
        }
      } catch (error) {
        const message = toErrorMessage(error);
        console.error(`[anythingllm/sync] No se pudo cargar "${document.name}":`, message);
        store.updateDocument(document.id, { anythingLLMSyncError: message });
        errors.push({ documentId: document.id, name: document.name, error: message });
      }
    }
  });
  await Promise.all(workers);

  const pendingEntries = [...pendingIndex.entries()];
  const indexBatchSize = 10;
  for (let offset = 0; offset < pendingEntries.length; offset += indexBatchSize) {
    const batch = pendingEntries.slice(offset, offset + indexBatchSize);
    try {
      const response = await fetchAnythingLLM(
        `/api/v1/workspace/${encodeURIComponent(slug)}/update-embeddings`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adds: batch.map(([path]) => path), deletes: [] }),
        },
      );
      await responseJson<unknown>(response);
      for (const [, document] of batch) {
        store.updateDocument(document.id, {
          anythingLLMSyncedAt: new Date().toISOString(),
          anythingLLMSyncError: null,
        });
      }
    } catch (error) {
      const message = toErrorMessage(error);
      console.error(`[anythingllm/sync] Falló un lote de indexación (${offset + 1}-${offset + batch.length}):`, message);
      for (const [, document] of batch) {
        store.updateDocument(document.id, { anythingLLMSyncError: message });
        errors.push({ documentId: document.id, name: document.name, error: message });
      }
    }
  }

  const failedIds = new Set(errors.map((error) => error.documentId));
  const synced = documents.length - failedIds.size;
  return { total: documents.length, synced, failed: failedIds.size, errors };
}

export async function syncDocumentsToAnythingLLM(
  documents: DocumentRecord[],
  workspaceSlug = config.anythingLLM.chatModel,
): Promise<SyncDocumentsResult> {
  try {
    return await syncBatch(documents, workspaceSlug);
  } catch (error) {
    const message = toErrorMessage(error);
    console.error('[anythingllm/sync] Error inesperado:', message);
    for (const document of documents) {
      store.updateDocument(document.id, { anythingLLMSyncError: message });
    }
    return {
      total: documents.length,
      synced: 0,
      failed: documents.length,
      errors: documents.map((document) => ({
        documentId: document.id,
        name: document.name,
        error: message,
      })),
    };
  }
}
