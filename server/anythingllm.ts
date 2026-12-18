import { config } from './config.ts';
import { store } from './store.ts';
import {
  isImageExtension,
  readStoredFile,
  resolveMimeType,
  sanitizeOriginalFilename,
} from './fileStorage.ts';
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

export interface AnythingLLMAttachment {
  name: string;
  mime: string;
  contentString: string;
}

export function anythingLLMRoot(): string {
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

export async function getAcceptedFileTypes(): Promise<Record<string, string[]> | null> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey) return null;
  try {
    const response = await fetchAnythingLLM('/api/v1/document/accepted-file-types');
    const result = await responseJson<{ types?: Record<string, string[]> }>(response);
    return result.types ?? null;
  } catch (err) {
    console.warn('[anythingllm/accepted-file-types]', toErrorMessage(err));
    return null;
  }
}

export async function removeDocumentFromWorkspace(slug: string, docPath: string): Promise<void> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey || !slug || !docPath) return;
  try {
    const response = await fetchAnythingLLM(
      `/api/v1/workspace/${encodeURIComponent(slug)}/update-embeddings`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adds: [], deletes: [docPath] }),
      },
    );
    await responseJson<unknown>(response);
  } catch (err) {
    console.warn('[anythingllm/remove-embedding]', toErrorMessage(err));
  }
}

export async function removeAnythingLLMDocuments(docPaths: string[]): Promise<void> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey || docPaths.length === 0) return;
  try {
    const response = await fetchAnythingLLM('/api/v1/system/remove-documents', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: docPaths }),
    });
    await responseJson<unknown>(response);
  } catch (err) {
    console.warn('[anythingllm/remove-documents]', toErrorMessage(err));
  }
}

function makeFallbackDocumentText(document: DocumentRecord): string {
  const chunks = store.getChunksByDocumentId(document.id);
  if (chunks.length === 0) {
    throw new Error('El documento no tiene archivo original ni fragmentos locales para sincronizar.');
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

function sanitizeFolderName(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'permanentes';
}

function getMatchingPath(documents: WorkspaceDocument[], originalFilename: string, docId: string): string | null {
  const safeBase = sanitizeOriginalFilename(originalFilename);
  const stableFallback = `consulta-documental-${docId}.txt`;
  for (const doc of documents) {
    const docPath = doc.docpath;
    if (!docPath) continue;
    if (
      doc.filename?.startsWith(stableFallback) ||
      docPath.includes(stableFallback) ||
      doc.filename === safeBase ||
      docPath.includes(`/${safeBase}-`)
    ) {
      return docPath;
    }
  }
  return null;
}

/**
 * Sube el archivo ORIGINAL (PDF, Word, Excel, PowerPoint, CSV, TXT, etc.) a AnythingLLM
 * usando /api/v1/document/upload/{folderName} con metadata estructurada.
 * Solo recurre a texto sintetizado si un registro antiguo no tiene archivo binario guardado en disco.
 */
async function uploadOriginalDocument(
  document: DocumentRecord,
  folderName: string,
): Promise<string> {
  const form = new FormData();
  const originalBuffer = readStoredFile(document.storagePath);

  if (originalBuffer) {
    const safeFilename = sanitizeOriginalFilename(document.originalFilename);
    const mimeType = resolveMimeType(safeFilename, document.mimeType);
    form.append(
      'file',
      new Blob([new Uint8Array(originalBuffer)], { type: mimeType }),
      safeFilename,
    );
  } else {
    const fallbackFilename = `consulta-documental-${document.id}.txt`;
    form.append(
      'file',
      new Blob([makeFallbackDocumentText(document)], { type: 'text/plain' }),
      fallbackFilename,
    );
  }

  const metadata = {
    title: document.name.slice(0, 200),
    docAuthor: document.uploadedByName ?? 'Administrador ESAP',
    description: document.citationReference
      ? document.citationReference.slice(0, 400)
      : `Documento permanente (${document.sourceKind?.toUpperCase() ?? 'ARCHIVO'}) cargado desde el panel de administración.`,
    docSource: 'ESAP Consulta Documental (Permanente)',
  };
  form.append('metadata', JSON.stringify(metadata));

  const safeFolder = sanitizeFolderName(folderName);
  const uploadPath = `/api/v1/document/upload/${encodeURIComponent(safeFolder)}`;

  const response = await fetchAnythingLLM(uploadPath, {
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

/**
 * Construye adjuntos TEMPORALES para /api/v1/workspace/{slug}/stream-chat según Swagger:
 * - Documentos (PDF, Word, Excel, PowerPoint, CSV, TXT, etc.): mime = "application/anythingllm-document"
 * - Imágenes (PNG, JPG, WEBP, GIF): mime real de la imagen
 */
export function buildTemporaryAttachments(documents: DocumentRecord[]): {
  attachments: AnythingLLMAttachment[];
  skipped: string[];
} {
  const attachments: AnythingLLMAttachment[] = [];
  const skipped: string[] = [];
  const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
  let totalBytes = 0;

  for (const doc of documents) {
    if (doc.scope !== 'temporary') continue;

    const safeName = sanitizeOriginalFilename(doc.originalFilename);
    const rawBuffer = readStoredFile(doc.storagePath);

    let buffer: Buffer;
    let dataMime: string;
    if (rawBuffer) {
      buffer = rawBuffer;
      dataMime = resolveMimeType(safeName, doc.mimeType);
    } else {
      // Referencia textual pegada directamente en el chat (sin archivo binario)
      const chunks = store.getChunksByDocumentId(doc.id);
      if (chunks.length === 0) {
        skipped.push(doc.name);
        continue;
      }
      const header = [
        `Título: ${doc.name}`,
        doc.citationReference ? `Referencia: ${doc.citationReference}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const content = `${header}\n\n${chunks.map((c) => c.content).join('\n\n')}`;
      buffer = Buffer.from(content, 'utf8');
      dataMime = 'text/plain';
    }

    if (totalBytes + buffer.length > MAX_TOTAL_BYTES) {
      skipped.push(doc.name);
      continue;
    }
    totalBytes += buffer.length;

    const isImg = isImageExtension(safeName) || dataMime.startsWith('image/');
    attachments.push({
      name: safeName,
      mime: isImg ? dataMime : 'application/anythingllm-document',
      contentString: `data:${dataMime};base64,${buffer.toString('base64')}`,
    });
  }

  return { attachments, skipped };
}

async function syncBatch(documents: DocumentRecord[], slug: string): Promise<SyncDocumentsResult> {
  const permanentDocs = documents.filter((doc) => doc.scope !== 'temporary');
  const errors: SyncError[] = [];
  if (permanentDocs.length === 0) {
    return { total: 0, synced: 0, failed: 0, errors };
  }

  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey) {
    const error = 'Falta configurar AnythingLLM en el servidor.';
    for (const document of permanentDocs) {
      store.updateDocument(document.id, { anythingLLMSyncError: error });
      errors.push({ documentId: document.id, name: document.name, error });
    }
    return { total: permanentDocs.length, synced: 0, failed: permanentDocs.length, errors };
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
    for (const document of permanentDocs) {
      store.updateDocument(document.id, { anythingLLMSyncError: message });
      errors.push({ documentId: document.id, name: document.name, error: message });
    }
    return { total: permanentDocs.length, synced: 0, failed: permanentDocs.length, errors };
  }

  const pendingIndex = new Map<string, DocumentRecord>();
  const indexedPaths = new Set(
    workspaceDocuments
      .map((document) => document.docpath)
      .filter((docpath): docpath is string => Boolean(docpath)),
  );
  let cursor = 0;
  const concurrency = Math.min(3, permanentDocs.length);
  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < permanentDocs.length) {
      const index = cursor++;
      const document = permanentDocs[index];
      try {
        const existingPath = getMatchingPath(
          workspaceDocuments,
          document.originalFilename,
          document.id,
        );
        const docPath =
          existingPath ??
          document.anythingLLMDocPath ??
          (await uploadOriginalDocument(document, slug));
        if (indexedPaths.has(docPath)) {
          store.updateDocument(document.id, {
            anythingLLMDocPath: docPath,
            anythingLLMSyncedAt: new Date().toISOString(),
            anythingLLMSyncError: null,
          });
        } else {
          pendingIndex.set(docPath, document);
          store.updateDocument(document.id, {
            anythingLLMDocPath: docPath,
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
          body: JSON.stringify({ adds: batch.map(([docPath]) => docPath), deletes: [] }),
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
      console.error(
        `[anythingllm/sync] Falló un lote de indexación (${offset + 1}-${offset + batch.length}):`,
        message,
      );
      for (const [, document] of batch) {
        store.updateDocument(document.id, { anythingLLMSyncError: message });
        errors.push({ documentId: document.id, name: document.name, error: message });
      }
    }
  }

  const failedIds = new Set(errors.map((error) => error.documentId));
  const synced = permanentDocs.length - failedIds.size;
  return { total: permanentDocs.length, synced, failed: failedIds.size, errors };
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
    const permanentDocs = documents.filter((doc) => doc.scope !== 'temporary');
    for (const document of permanentDocs) {
      store.updateDocument(document.id, { anythingLLMSyncError: message });
    }
    return {
      total: permanentDocs.length,
      synced: 0,
      failed: permanentDocs.length,
      errors: permanentDocs.map((document) => ({
        documentId: document.id,
        name: document.name,
        error: message,
      })),
    };
  }
}
