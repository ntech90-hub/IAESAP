import { config } from './config.ts';
import { store } from './store.ts';
import { validateOutboundUrl } from './security.ts';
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

  const targetUrl = validateOutboundUrl(`${anythingLLMRoot()}${path}`);
  const controller = new AbortController();
  const timeoutMs = path.endsWith('/update-embeddings') ? 10 * 60 * 1000 : 120 * 1000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.anythingLLM.apiKey}`,
        ...init.headers,
      },
      redirect: 'manual',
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

/**
 * Fija o desfija un documento en el workspace de AnythingLLM (/update-pin).
 * Cuando está fijado, AnythingLLM incluye el documento COMPLETO en el contexto del LLM
 * en lugar de limitarse a unos pocos fragmentos vectoriales.
 */
export async function pinDocumentInWorkspace(
  slug: string,
  docPath: string,
  pinStatus: boolean,
): Promise<boolean> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey || !slug || !docPath) {
    return false;
  }
  try {
    const response = await fetchAnythingLLM(
      `/api/v1/workspace/${encodeURIComponent(slug)}/update-pin`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docPath, pinStatus }),
      },
    );
    await responseJson<unknown>(response);
    return true;
  } catch (err) {
    console.warn('[anythingllm/update-pin]', toErrorMessage(err));
    return false;
  }
}

export async function removeDocumentFromWorkspace(
  slug: string,
  docPath: string,
  wasPinned = false,
): Promise<void> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey || !slug || !docPath) return;
  if (wasPinned) {
    await pinDocumentInWorkspace(slug, docPath, false);
  }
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

function makeReferenceDocumentText(document: DocumentRecord): string {
  const chunks = store.getChunksByDocumentId(document.id);
  if (chunks.length === 0) {
    throw new Error('La referencia bibliográfica no tiene texto para sincronizar.');
  }

  const header = [
    `Título: ${document.name}`,
    document.citationReference ? `Referencia: ${document.citationReference}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = chunks.map((chunk) => chunk.content).join('\n\n');
  return `${header}\n\n${body}`;
}

function sanitizeFolderName(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'permanentes';
}

export function isSyntheticTxtDocPath(docPath: string | null | undefined, docId: string): boolean {
  if (!docPath) return false;
  return docPath.includes(`consulta-documental-${docId}.txt`);
}

function getMatchingPath(
  documents: WorkspaceDocument[],
  originalFilename: string,
  docId: string,
  hasOriginalBinary: boolean,
): string | null {
  const safeBase = sanitizeOriginalFilename(originalFilename);
  const stableFallback = `consulta-documental-${docId}.txt`;

  for (const doc of documents) {
    const docPath = doc.docpath;
    if (!docPath) continue;
    // Priorizar siempre coincidencia con el nombre real del archivo original (PDF, DOCX, XLSX, PPTX, etc.)
    if (doc.filename === safeBase || docPath.includes(`/${safeBase}-`)) {
      return docPath;
    }
  }

  // Solo aceptar el antiguo fallback .txt si NO tenemos archivo binario original en disco
  if (!hasOriginalBinary) {
    for (const doc of documents) {
      const docPath = doc.docpath;
      if (!docPath) continue;
      if (doc.filename?.startsWith(stableFallback) || docPath.includes(stableFallback)) {
        return docPath;
      }
    }
  }

  return null;
}

/**
 * Sube el archivo ORIGINAL (PDF, Word, Excel, PowerPoint, CSV, TXT, imágenes, etc.) a AnythingLLM
 * usando /api/v1/document/upload/{folderName} con metadata estructurada.
 * NUNCA transforma un archivo binario en .txt. Solo genera texto plano para referencias pegadas.
 */
async function uploadOriginalDocument(
  document: DocumentRecord,
  folderName: string,
): Promise<string> {
  const form = new FormData();
  const originalBuffer = readStoredFile(document.storagePath);
  const scopeLabel = document.scope === 'temporary' ? 'Temporal' : 'Permanente';

  if (originalBuffer) {
    const safeFilename = sanitizeOriginalFilename(document.originalFilename);
    const mimeType = resolveMimeType(safeFilename, document.mimeType);
    form.append(
      'file',
      new Blob([new Uint8Array(originalBuffer)], { type: mimeType }),
      safeFilename,
    );
  } else if (document.sourceKind === 'reference') {
    const safeFilename = sanitizeOriginalFilename(
      document.originalFilename || `referencia-${document.id}.txt`,
    );
    form.append(
      'file',
      new Blob([makeReferenceDocumentText(document)], { type: 'text/plain' }),
      safeFilename.endsWith('.txt') ? safeFilename : `${safeFilename}.txt`,
    );
  } else {
    throw new Error(
      `No se encontró el archivo original "${document.originalFilename}" en el servidor. Vuelve a cargarlo en su formato original para enviarlo completo a AnythingLLM sin convertirlo a TXT.`,
    );
  }

  const metadata = {
    title: document.name.slice(0, 200),
    docAuthor: document.uploadedByName ?? (document.scope === 'temporary' ? 'Usuario ESAP' : 'Administrador ESAP'),
    description: document.citationReference
      ? document.citationReference.slice(0, 400)
      : `Documento ${scopeLabel.toLowerCase()} (${document.sourceKind?.toUpperCase() ?? 'ARCHIVO'}) adherido en su formato original.`,
    docSource: `ESAP Consulta Documental (${scopeLabel})`,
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
 * Construye adjuntos de respaldo para /stream-chat únicamente cuando un archivo temporal
 * no pudo ser adherido directamente al workspace de AnythingLLM.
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
    } else if (doc.sourceKind === 'reference') {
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
    } else {
      skipped.push(doc.name);
      continue;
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

/**
 * Adhiere un documento TEMPORAL (archivo original o referencia) al workspace de AnythingLLM,
 * lo indexa con update-embeddings y lo fija (update-pin) para análisis completo.
 * Se guarda en carpeta "temporales" y conserva scope='temporary' para limpiarse al borrar
 * la fuente o la conversación.
 */
export async function syncTemporaryDocumentToWorkspace(
  document: DocumentRecord,
  workspaceSlug = config.anythingLLM.chatModel,
): Promise<SyncDocumentsResult> {
  if (!config.anythingLLM.baseUrl || !config.anythingLLM.apiKey) {
    const error = 'Falta configurar AnythingLLM en el servidor.';
    store.updateDocument(document.id, { anythingLLMSyncError: error });
    return {
      total: 1,
      synced: 0,
      failed: 1,
      errors: [{ documentId: document.id, name: document.name, error }],
    };
  }

  const slug = (workspaceSlug || '').trim();
  if (!slug || slug === 'default') {
    const error = 'No hay un workspace de AnythingLLM configurado para adherir este archivo.';
    store.updateDocument(document.id, { anythingLLMSyncError: error });
    return {
      total: 1,
      synced: 0,
      failed: 1,
      errors: [{ documentId: document.id, name: document.name, error }],
    };
  }

  try {
    const folder = document.conversationId
      ? `temporales-${document.conversationId.slice(0, 8)}`
      : 'temporales';

    const docPath = await uploadOriginalDocument(document, folder);

    const embedResponse = await fetchAnythingLLM(
      `/api/v1/workspace/${encodeURIComponent(slug)}/update-embeddings`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adds: [docPath], deletes: [] }),
      },
    );
    await responseJson<unknown>(embedResponse);

    // Fijar el documento temporal en el workspace para que la IA analice TODO su contenido
    const pinned = await pinDocumentInWorkspace(slug, docPath, true);

    store.updateDocument(document.id, {
      anythingLLMDocPath: docPath,
      anythingLLMWorkspaceSlug: slug,
      anythingLLMPinned: pinned,
      anythingLLMSyncedAt: new Date().toISOString(),
      anythingLLMSyncError: null,
    });

    return { total: 1, synced: 1, failed: 0, errors: [] };
  } catch (error) {
    const message = toErrorMessage(error);
    console.error(`[anythingllm/temp-sync] No se pudo adherir "${document.name}":`, message);
    store.updateDocument(document.id, { anythingLLMSyncError: message });
    return {
      total: 1,
      synced: 0,
      failed: 1,
      errors: [{ documentId: document.id, name: document.name, error: message }],
    };
  }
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

  const cleanSlug = (slug || '').trim();
  if (!cleanSlug || cleanSlug === 'default') {
    const error = 'No hay un workspace de AnythingLLM configurado.';
    for (const document of permanentDocs) {
      store.updateDocument(document.id, { anythingLLMSyncError: error });
      errors.push({ documentId: document.id, name: document.name, error });
    }
    return { total: permanentDocs.length, synced: 0, failed: permanentDocs.length, errors };
  }

  let workspaceDocuments: WorkspaceDocument[];
  try {
    const response = await fetchAnythingLLM(`/api/v1/workspace/${encodeURIComponent(cleanSlug)}`);
    const result = await responseJson<{
      workspace?: { documents?: WorkspaceDocument[] } | Array<{ documents?: WorkspaceDocument[] }>;
    }>(response);
    const workspace = Array.isArray(result.workspace) ? result.workspace[0] : result.workspace;
    if (!workspace) throw new Error(`No se encontró el workspace "${cleanSlug}" en AnythingLLM.`);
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
  const obsoleteTxtPaths = new Map<string, string>();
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
        const hasOriginalBinary = Boolean(readStoredFile(document.storagePath));
        const existingPath = getMatchingPath(
          workspaceDocuments,
          document.originalFilename,
          document.id,
          hasOriginalBinary,
        );

        const prevDocPath = document.anythingLLMDocPath ?? null;
        const prevIsSyntheticTxt = isSyntheticTxtDocPath(prevDocPath, document.id);
        const shouldReplaceSyntheticTxt = hasOriginalBinary && prevIsSyntheticTxt;

        // Si ya tenemos el archivo original en disco y antes estaba subido como .txt,
        // subimos el original y programamos la eliminación del .txt obsoleto.
        const reusableStoredPath =
          prevDocPath && !shouldReplaceSyntheticTxt ? prevDocPath : null;

        let docPath = existingPath ?? reusableStoredPath;
        if (!docPath) {
          docPath = await uploadOriginalDocument(document, cleanSlug);
          if (shouldReplaceSyntheticTxt && prevDocPath) {
            obsoleteTxtPaths.set(document.id, prevDocPath);
          }
        }

        if (indexedPaths.has(docPath)) {
          // Intentar fijar el documento cuando es de tamaño manejable para análisis completo
          const shouldPin = document.chunkCount <= 35;
          const pinned = shouldPin ? await pinDocumentInWorkspace(cleanSlug, docPath, true) : Boolean(document.anythingLLMPinned);
          store.updateDocument(document.id, {
            anythingLLMDocPath: docPath,
            anythingLLMWorkspaceSlug: cleanSlug,
            anythingLLMPinned: pinned,
            anythingLLMSyncedAt: new Date().toISOString(),
            anythingLLMSyncError: null,
          });
        } else {
          pendingIndex.set(docPath, document);
          store.updateDocument(document.id, {
            anythingLLMDocPath: docPath,
            anythingLLMWorkspaceSlug: cleanSlug,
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
        `/api/v1/workspace/${encodeURIComponent(cleanSlug)}/update-embeddings`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adds: batch.map(([docPath]) => docPath), deletes: [] }),
        },
      );
      await responseJson<unknown>(response);

      for (const [docPath, document] of batch) {
        const shouldPin = document.chunkCount <= 35;
        const pinned = shouldPin ? await pinDocumentInWorkspace(cleanSlug, docPath, true) : false;
        store.updateDocument(document.id, {
          anythingLLMDocPath: docPath,
          anythingLLMWorkspaceSlug: cleanSlug,
          anythingLLMPinned: pinned,
          anythingLLMSyncedAt: new Date().toISOString(),
          anythingLLMSyncError: null,
        });

        const oldTxt = obsoleteTxtPaths.get(document.id);
        if (oldTxt) {
          await removeDocumentFromWorkspace(cleanSlug, oldTxt, true);
          await removeAnythingLLMDocuments([oldTxt]);
        }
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
