import crypto from 'crypto';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';

import { config } from './server/config.ts';
import { store } from './server/store.ts';
import {
  clearSessionCookie,
  extractToken,
  getClientIp,
  hashPassword,
  requireAdmin,
  requireUser,
  revokeToken,
  setSessionCookie,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import {
  AccountLockoutTracker,
  escapeCsvCell,
  hasDangerousObjectKeys,
  isSafeResourceId,
  resolveRequestId,
  safeEqualHex,
  validateFileSignature,
} from './server/security.ts';
import {
  adminLoginSchema,
  assignDocumentsSchema,
  chatMessageSchema,
  createWorkspaceSchema,
  normalizePhone,
  normalizePhoneDigits,
  registrationSchema,
  sanitizeTextInput,
  userLoginSchema,
} from './server/validators.ts';
import {
  chunkExtractedPages,
  embedTextsWithAnythingLLM,
  extractTextFromBuffer,
  getDocumentContextForPrompt,
} from './server/rag.ts';
import { streamRagAnswer } from './server/ollama.ts';
import {
  buildTemporaryAttachments,
  createAnythingLLMWorkspace,
  getAcceptedFileTypes,
  isSyntheticTxtDocPath,
  removeAnythingLLMDocuments,
  removeDocumentFromWorkspace,
  syncDocumentsToAnythingLLM,
  syncTemporaryDocumentToWorkspace,
} from './server/anythingllm.ts';
import {
  ALLOWED_PERMANENT_EXTENSIONS,
  ALLOWED_TEMPORARY_EXTENSIONS,
  deleteStoredFile,
  detectSourceKind,
  getNormalizedExtension,
  isAllowedPermanentExtension,
  isAllowedTemporaryExtension,
  isImageExtension,
  readStoredFile,
  resolveMimeType,
  sanitizeOriginalFilename,
  saveUploadedFile,
  supportsLocalTextExtraction,
} from './server/fileStorage.ts';
import type { DocumentRecord, SourceCitation, WorkspaceRecord } from './server/types.ts';

function sanitizeDocForAdmin(doc: DocumentRecord) {
  const { storagePath: _hidden, ...safe } = doc;
  return {
    ...safe,
    scope: doc.scope ?? 'permanent',
    sourceKind: doc.sourceKind ?? detectSourceKind(doc.originalFilename),
    workspaceIds: doc.workspaceIds?.filter((id, index, ids) =>
      id && ids.indexOf(id) === index
    ) ?? (doc.workspaceId ? [doc.workspaceId] : []),
  };
}

function sanitizeDocForUser(doc: DocumentRecord) {
  return {
    id: doc.id,
    name: doc.name,
    originalFilename: doc.originalFilename,
    mimeType: doc.mimeType,
    sourceKind: doc.sourceKind ?? detectSourceKind(doc.originalFilename),
    scope: doc.scope ?? 'permanent',
    conversationId: doc.conversationId ?? null,
    citationReference: doc.citationReference ?? null,
    fileSizeBytes: doc.fileSizeBytes,
    chunkCount: doc.chunkCount,
    indexedAt: doc.indexedAt,
    uploadedBy: doc.uploadedBy,
    workspaceId: doc.workspaceId ?? null,
    workspaceIds: doc.workspaceIds?.filter((id, index, ids) =>
      id && ids.indexOf(id) === index
    ) ?? (doc.workspaceId ? [doc.workspaceId] : []),
    anythingLLMSyncError: doc.anythingLLMSyncError ?? null,
    workspaceSynced: Boolean(doc.anythingLLMDocPath && !doc.anythingLLMSyncError),
    workspacePinned: Boolean(doc.anythingLLMPinned),
  };
}

const PERMANENT_FORMAT_LABEL =
  'PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint (.ppt, .pptx), CSV, TXT, MD, HTML, JSON, XML, RTF, ODT, ODS, ODP o EPUB';
const TEMPORARY_FORMAT_LABEL = `${PERMANENT_FORMAT_LABEL}, o imágenes (.png, .jpg, .webp, .gif)`;

const uploadPermanent = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploadMaxBytes },
  fileFilter: (_req, file, cb) => {
    const ext = getNormalizedExtension(file.originalname);
    if (!isAllowedPermanentExtension(ext)) {
      cb(new Error(`Formato no permitido. Se aceptan: ${PERMANENT_FORMAT_LABEL}.`));
      return;
    }
    cb(null, true);
  },
});

const uploadTemporary = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploadMaxBytes },
  fileFilter: (_req, file, cb) => {
    const ext = getNormalizedExtension(file.originalname);
    if (!isAllowedTemporaryExtension(ext)) {
      cb(new Error(`Formato no permitido. Se aceptan: ${TEMPORARY_FORMAT_LABEL}.`));
      return;
    }
    cb(null, true);
  },
});

const bibliographyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploadMaxBytes },
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.csv') {
      cb(new Error('Formato no permitido. Solo se acepta un archivo CSV.'));
      return;
    }
    cb(null, true);
  },
});

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Request correlation ID for tracing and audit logs
  app.use((req, res, next) => {
    const requestId = resolveRequestId(req);
    (req as AuthedRequest & { requestId?: string }).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: config.isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: ["'self'", 'data:', 'blob:'],
              connectSrc: ["'self'"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
              frameAncestors: ["'self'"],
              upgradeInsecureRequests: [],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
      xFrameOptions: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: config.isProd
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
    }),
  );

  // Evitar almacenamiento en caché de respuestas de la API
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  if (config.corsOrigin) {
    app.use(
      cors({
        origin: config.corsOrigin.split(',').map((o) => o.trim()),
        credentials: true,
      }),
    );
  }

  app.use(express.json({ limit: '1mb' }));

  // Bloqueo de llaves peligrosas (prototype pollution) en payloads JSON
  app.use('/api', (req, res, next) => {
    if (req.body && typeof req.body === 'object' && hasDangerousObjectKeys(req.body)) {
      res.status(400).json({ error: 'La solicitud contiene propiedades no permitidas.' });
      return;
    }
    next();
  });

  // Validación estricta de identificadores de ruta (:id) contra caracteres de inyección
  app.param('id', (_req, res, next, idValue) => {
    if (!isSafeResourceId(idValue)) {
      res.status(400).json({ error: 'Identificador de recurso inválido.' });
      return;
    }
    next();
  });

  const userLoginLockout = new AccountLockoutTracker(5, 15 * 60 * 1000, 15 * 60 * 1000);
  const adminLoginLockout = new AccountLockoutTracker(5, 15 * 60 * 1000, 15 * 60 * 1000);
  const dummyPasswordHash = hashPassword(crypto.randomBytes(24).toString('hex'));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Por favor espera un momento.' },
  });

  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    message: { error: 'Has enviado muchas consultas seguidas. Espera unos segundos.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos de acceso. Espera unos minutos e intenta de nuevo.' },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas cargas de archivos seguidas. Espera unos minutos.' },
  });

  const exportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas exportaciones recientes. Espera unos minutos.' },
  });

  app.use('/api', apiLimiter);

  // Health check
  app.get('/api/health', (_req, res) => {
    const anythingLLMConfigured = Boolean(config.anythingLLM.baseUrl && config.anythingLLM.apiKey);
    res.json({
      status: 'ok',
      engine: anythingLLMConfigured ? 'anythingllm' : config.ollama.baseUrl ? 'ollama' : 'hybrid',
      chatModel: anythingLLMConfigured ? config.anythingLLM.chatModel : config.ollama.chatModel,
      embedModel: anythingLLMConfigured ? config.anythingLLM.embedModel : config.ollama.embedModel,
      embedDimensions: anythingLLMConfigured
        ? config.anythingLLM.embedDimensions
        : config.ollama.embedDimensions,
      numCtx: anythingLLMConfigured ? config.anythingLLM.numCtx : config.ollama.numCtx,
    });
  });

  // Autocompletado público de entidades ya registradas
  app.get('/api/entities', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ entities: store.suggestEntities(q) });
  });

  // Listado público de temáticas (workspaces) disponibles para el registro
  app.get('/api/workspaces', (_req, res) => {
    const workspaces = store.listWorkspaces();
    const documents = store.listDocuments();
    res.json({
      workspaces: workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        description: workspace.description ?? '',
        documentCount: documents.filter(
          (document) => document.status === 'ready' && (
            document.workspaceIds?.includes(workspace.id)
            || (!document.workspaceIds?.length && document.workspaceId === workspace.id)
          ),
        ).length,
      })),
    });
  });

  const USER_SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;
  const USER_SESSION_TTL_SEC = 60 * 60 * 24 * 30;

  // Registro obligatorio de funcionario (Ley 1581 de 2012)
  app.post('/api/auth/register', authLimiter, (req, res) => {
    const parsed = registrationSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Revisa los datos ingresados.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const rawWorkspaceId = parsed.data.workspaceId?.trim() || null;
    if (rawWorkspaceId && !store.findWorkspaceById(rawWorkspaceId)) {
      res.status(400).json({ error: 'La temática de consulta seleccionada no es válida.' });
      return;
    }

    const normalizedEmail = sanitizeTextInput(parsed.data.email).toLowerCase();
    const normalizedPhone = normalizePhone(parsed.data.phone);
    const normalizedDocNum = sanitizeTextInput(parsed.data.documentNumber);

    const existing = store.findUserByDocument(parsed.data.documentType, normalizedDocNum);
    if (existing) {
      const savedEmail = (existing.email ?? '').trim().toLowerCase();
      const savedPhoneDigits = normalizePhoneDigits(existing.phone ?? '');
      const inputPhoneDigits = normalizePhoneDigits(normalizedPhone);
      const credentialsMatch =
        savedEmail === normalizedEmail && savedPhoneDigits === inputPhoneDigits;

      if (!credentialsMatch) {
        res.status(409).json({
          error:
            'Este documento ya se encuentra registrado. Ingresa por la pestaña «Iniciar sesión» con tu correo electrónico, teléfono y número de documento.',
        });
        return;
      }
    }

    const ip = getClientIp(req);
    const { user, reused } = store.upsertUserByDocument({
      fullName: sanitizeTextInput(parsed.data.fullName),
      documentType: parsed.data.documentType,
      documentNumber: normalizedDocNum,
      email: normalizedEmail,
      phone: normalizedPhone,
      entity: sanitizeTextInput(parsed.data.entity),
      position: sanitizeTextInput(parsed.data.position),
      workspaceId: rawWorkspaceId,
      consentAcceptedAt: new Date().toISOString(),
      consentIp: ip,
      consentVersion: config.consentVersion,
    });

    const conversation =
      (reused ? store.findLatestConversationByUser(user.id) : undefined) ??
      store.createConversation(user.id, 'Nueva conversación');
    const token = signToken(
      {
        sub: user.id,
        kind: 'user',
        name: user.fullName,
      },
      USER_SESSION_TTL_SEC,
    );

    setSessionCookie(res, 'cd_user_session', token, USER_SESSION_MAX_AGE_MS, req);
    res.status(reused ? 200 : 201).json({
      user,
      reused,
      conversation,
      token,
    });
  });

  // Inicio de sesión rápido para usuarios ya registrados (correo + teléfono + número de documento)
  app.post('/api/auth/login', authLimiter, (req, res) => {
    const parsed = userLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Verifica tu correo, teléfono y número de documento.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const userLockKey = `${parsed.data.email}|${parsed.data.documentNumber.trim().toUpperCase()}`;
    const userRetryAfter = userLoginLockout.getRemainingLockSeconds(userLockKey);
    if (userRetryAfter > 0) {
      res.setHeader('Retry-After', String(userRetryAfter));
      res.status(429).json({
        error: 'Cuenta temporalmente bloqueada por múltiples intentos fallidos. Espera unos minutos e intenta de nuevo.',
      });
      return;
    }

    const user = store.findUserByLoginCredentials(
      parsed.data.email,
      parsed.data.phone,
      parsed.data.documentNumber,
    );
    if (!user) {
      const lockState = userLoginLockout.recordFailure(userLockKey);
      store.addAuditLog({
        adminId: null,
        adminEmail: parsed.data.email,
        action: lockState.locked ? 'USER_LOGIN_LOCKED' : 'USER_LOGIN_FAILED',
        targetType: 'user',
        targetId: null,
        metadata: { reason: 'credentials_mismatch' },
        ipAddress: getClientIp(req),
        requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
      });
      res.status(401).json({
        error:
          'No encontramos un registro que coincida con ese correo, teléfono y número de documento. Verifica tus datos o regístrate por primera vez.',
      });
      return;
    }

    userLoginLockout.reset(userLockKey);

    const conversation =
      store.findLatestConversationByUser(user.id) ??
      store.createConversation(user.id, 'Nueva conversación');
    const token = signToken(
      {
        sub: user.id,
        kind: 'user',
        name: user.fullName,
      },
      USER_SESSION_TTL_SEC,
    );

    setSessionCookie(res, 'cd_user_session', token, USER_SESSION_MAX_AGE_MS, req);
    res.json({
      user,
      reused: true,
      conversation,
      token,
    });
  });

  app.get('/api/auth/me', requireUser, (req: AuthedRequest, res) => {
    const user = store.findUserById(req.session!.sub);
    if (!user) {
      clearSessionCookie(res, 'cd_user_session', req);
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractToken(req, 'cd_user_session');
    revokeToken(token);
    clearSessionCookie(res, 'cd_user_session', req);
    res.json({ ok: true });
  });

  // --- ADMIN ROUTES ---

  app.get('/api/admin/workspaces', requireAdmin, (_req, res) => {
    const workspaces = store.listWorkspaces();
    const documents = store.listDocuments();
    res.json({
      workspaces: workspaces.map((workspace) => ({
        ...workspace,
        documentCount: documents.filter((document) =>
          document.workspaceIds?.includes(workspace.id)
          || (!document.workspaceIds?.length && document.workspaceId === workspace.id)
        ).length,
      })),
    });
  });

  app.post(['/api/admin/workspace', '/api/admin/workspaces'], requireAdmin, async (req: AuthedRequest, res) => {
    const parsed = createWorkspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', fieldErrors: parsed.error.flatten().fieldErrors });
      return;
    }

    const { name, description } = parsed.data;
    const localName = name.toLocaleLowerCase('es');
    if (store.listWorkspaces().some((workspace) => workspace.name.toLocaleLowerCase('es') === localName)) {
      res.status(409).json({ error: 'Ya existe un workspace con este nombre.' });
      return;
    }

    try {
      const anythingLLMWorkspace = await createAnythingLLMWorkspace(name);
      if (store.listWorkspaces().some((workspace) => workspace.slug === anythingLLMWorkspace.slug)) {
        res.status(409).json({ error: 'AnythingLLM ya tiene registrado un workspace con ese identificador.' });
        return;
      }
      const workspace = store.createWorkspace({
        name,
        description,
        slug: anythingLLMWorkspace.slug,
      });

      store.addAuditLog({
        adminId: req.session!.sub,
        adminEmail: req.session!.email ?? null,
        action: 'CREATE_WORKSPACE',
        targetType: 'workspace',
        targetId: workspace.id,
        metadata: { name },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ workspace: { ...workspace, documentCount: 0 } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No fue posible crear el workspace.';
      res.status(502).json({ error: message });
    }
  });

  app.delete('/api/admin/workspaces/:id', requireAdmin, (req: AuthedRequest, res) => {
    const { id } = req.params;
    const workspace = store.findWorkspaceById(id);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace no encontrado.' });
      return;
    }

    store.deleteWorkspace(id);
    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DELETE_WORKSPACE',
      targetType: 'workspace',
      targetId: id,
      metadata: { name: workspace.name, slug: workspace.slug },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  app.post('/api/admin/workspaces/:id/documents', requireAdmin, async (req: AuthedRequest, res) => {
    const { id } = req.params;
    const parsed = assignDocumentsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', fieldErrors: parsed.error.flatten().fieldErrors });
      return;
    }

    const { documentIds } = parsed.data;
    const workspace = store.findWorkspaceById(id);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace no encontrado.' });
      return;
    }

    const documents = documentIds.map((documentId) => store.findDocumentById(documentId));
    const missingIds = documentIds.filter((_, index) => !documents[index]);
    if (missingIds.length > 0) {
      res.status(404).json({ error: 'Uno o más documentos no existen.', documentIds: missingIds });
      return;
    }

    const foundDocuments = documents.filter(
      (document): document is DocumentRecord => document !== undefined,
    );
    const notReady = foundDocuments.filter((document) => document.status !== 'ready');
    if (notReady.length > 0) {
      res.status(409).json({
        error: 'Solo se pueden asignar documentos procesados e indexados localmente.',
        documentIds: notReady.map((document) => document.id),
      });
      return;
    }

    if (!store.assignDocumentsToWorkspace(documentIds, id)) {
      res.status(409).json({ error: 'No se pudieron asignar los documentos al workspace.' });
      return;
    }

    const sync = await syncDocumentsToAnythingLLM(
      foundDocuments,
      workspace.slug,
    );
    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DOCUMENTS_ASSIGNED_TO_WORKSPACE',
      targetType: 'workspace',
      targetId: workspace.id,
      metadata: { documentIds, synced: sync.synced, failed: sync.failed },
      ipAddress: getClientIp(req),
    });

    res.json({ workspace, assignedIds: documentIds, sync });
  });

  // Documentos visibles: permanentes del workspace + temporales propios del usuario/chat
  app.get('/api/documents', requireUser, (req: AuthedRequest, res) => {
    const userId = req.session!.sub;
    const conversationId =
      typeof req.query.conversationId === 'string' && req.query.conversationId.trim()
        ? req.query.conversationId.trim()
        : null;
    const user = store.findUserById(userId);

    const docs = store
      .listDocuments()
      .filter((d) => {
        if (d.status !== 'ready') return false;
        const scope = d.scope ?? 'permanent';
        if (scope === 'permanent') {
          if (user?.workspaceId) {
            const workspaceIds = d.workspaceIds?.length
              ? d.workspaceIds
              : (d.workspaceId ? [d.workspaceId] : []);
            return workspaceIds.includes(user.workspaceId) || workspaceIds.length === 0;
          }
          return true;
        }
        // Fuentes temporales: solo visibles para el funcionario que las subió
        if (d.uploadedBy !== userId) return false;
        if (conversationId && d.conversationId && d.conversationId !== conversationId) return false;
        return true;
      })
      .map(sanitizeDocForUser);

    res.json({ documents: docs });
  });

  // Fragmentos indexados de una fuente para inspección estilo NotebookLM
  app.get('/api/documents/:id/chunks', requireUser, (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc || doc.status !== 'ready') {
      res.status(404).json({ error: 'Fuente no encontrada.' });
      return;
    }
    if ((doc.scope ?? 'permanent') === 'temporary' && doc.uploadedBy !== req.session!.sub) {
      res.status(403).json({ error: 'No tienes acceso a esta fuente temporal.' });
      return;
    }
    const chunks = store.getChunksByDocumentId(doc.id).map((c) => ({
      id: c.id,
      chunkIndex: c.chunkIndex,
      page: c.page,
      section: c.section,
      tokenCount: c.tokenCount,
      content: c.content,
    }));
    res.json({
      document: sanitizeDocForUser(doc),
      chunks,
    });
  });

  // Subir fuente TEMPORAL desde el chat ("alimentación temporal" — NO altera el workspace permanente)
  app.post('/api/sources/upload', requireUser, uploadLimiter, uploadTemporary.single('file'), async (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: `Selecciona un archivo válido: ${TEMPORARY_FORMAT_LABEL}.` });
      return;
    }

    const sigCheck = validateFileSignature(file.buffer, getNormalizedExtension(file.originalname));
    if (!sigCheck.ok) {
      res.status(400).json({ error: sigCheck.reason ?? 'Firma de archivo no válida.' });
      return;
    }

    const rawConversationId =
      typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
        ? req.body.conversationId.trim()
        : null;
    if (rawConversationId) {
      const convo = store.findConversationById(rawConversationId);
      if (!convo || convo.userId !== req.session!.sub) {
        res.status(404).json({ error: 'Conversación no encontrada.' });
        return;
      }
    }

    const safeFilename = sanitizeOriginalFilename(file.originalname);
    const displayName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? sanitizeTextInput(req.body.name)
        : safeFilename.replace(/\.[^.]+$/, '');
    const citationReference =
      typeof req.body?.citationReference === 'string' && req.body.citationReference.trim()
        ? sanitizeTextInput(req.body.citationReference).slice(0, 600)
        : null;

    const mimeType = resolveMimeType(safeFilename, file.mimetype);
    const sourceKind = detectSourceKind(safeFilename);
    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');

    const storagePath = saveUploadedFile(file.buffer, safeFilename, 'temporary');
    const doc = store.createDocument({
      name: displayName,
      originalFilename: safeFilename,
      mimeType,
      sourceKind,
      scope: 'temporary',
      conversationId: rawConversationId,
      storagePath,
      citationReference,
      fileSizeBytes: file.size,
      checksumSha256: checksum,
      status: 'processing',
      errorMessage: null,
      chunkCount: 0,
      uploadedBy: req.session!.sub,
      indexedAt: null,
    });

    try {
      let enrichedChunks: Array<{
        chunkIndex: number;
        content: string;
        page: number | null;
        section: string | null;
        tokenCount: number;
        embedding?: number[];
      }> = [];

      if (supportsLocalTextExtraction(safeFilename)) {
        const pages = await extractTextFromBuffer(file.buffer, mimeType, safeFilename);
        if (pages.length > 0) {
          const chunks = chunkExtractedPages(pages);
          const embeddings = await embedTextsWithAnythingLLM(chunks.map((c) => c.content));
          enrichedChunks = chunks.map((c, idx) => ({
            ...c,
            embedding: embeddings?.[idx],
          }));
        }
      }

      if (enrichedChunks.length === 0) {
        const label = isImageExtension(safeFilename)
          ? 'Imagen adjunta temporalmente para interpretación visual en esta conversación.'
          : `Archivo temporal (${sourceKind.toUpperCase()}) conservado en su formato original para enviarse como adjunto de contexto en esta conversación.`;
        enrichedChunks = [
          {
            chunkIndex: 0,
            page: 1,
            section: 'Alimentación temporal del chat',
            tokenCount: Math.max(1, Math.ceil(label.length / 4)),
            content: `${displayName} (${safeFilename}). ${label}`,
          },
        ];
      }

      store.replaceChunksForDocument(doc.id, enrichedChunks);
      const updated = store.updateDocument(doc.id, {
        status: 'ready',
        chunkCount: enrichedChunks.length,
        indexedAt: new Date().toISOString(),
      });

      // Adherir también el archivo TEMPORAL en su formato ORIGINAL al workspace de AnythingLLM
      // y fijarlo (update-pin) para análisis completo. Se elimina del workspace al borrar la fuente o el chat.
      const user = store.findUserById(req.session!.sub);
      const assignedWorkspace = user?.workspaceId ? store.findWorkspaceById(user.workspaceId) : undefined;
      const targetWorkspaceSlug = assignedWorkspace?.slug ?? config.anythingLLM.chatModel;
      const sync =
        config.anythingLLM.baseUrl && config.anythingLLM.apiKey
          ? await syncTemporaryDocumentToWorkspace(updated!, targetWorkspaceSlug)
          : { total: 0, synced: 0, failed: 0, errors: [] };

      res.status(201).json({
        document: sanitizeDocForUser(store.findDocumentById(doc.id)!),
        sync,
      });
    } catch (err) {
      console.error('[sources/upload] Error procesando fuente temporal:', err);
      deleteStoredFile(storagePath);
      store.deleteDocument(doc.id);
      res.status(500).json({
        error: 'No fue posible procesar el archivo temporal. Verifica que no esté corrupto o protegido con contraseña.',
      });
    }
  });

  // Agregar una referencia bibliográfica TEMPORAL desde el chat
  app.post('/api/sources/reference', requireUser, async (req: AuthedRequest, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? sanitizeTextInput(req.body.title) : '';
    const rawCitation = typeof req.body?.citationReference === 'string' ? sanitizeTextInput(req.body.citationReference) : '';
    const rawContent = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const rawConversationId =
      typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
        ? req.body.conversationId.trim()
        : null;

    if (rawConversationId) {
      const convo = store.findConversationById(rawConversationId);
      if (!convo || convo.userId !== req.session!.sub) {
        res.status(404).json({ error: 'Conversación no encontrada.' });
        return;
      }
    }

    if (rawTitle.length < 3) {
      res.status(400).json({ error: 'Ingresa un título de al menos 3 caracteres para la referencia.' });
      return;
    }
    if (rawContent.length < 20) {
      res.status(400).json({ error: 'Ingresa el contenido o extracto de la referencia (mínimo 20 caracteres).' });
      return;
    }

    const safeContent = rawContent.slice(0, 200000);
    const buffer = Buffer.from(safeContent, 'utf8');
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    const slug = rawTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'referencia';

    const doc = store.createDocument({
      name: rawTitle.slice(0, 140),
      originalFilename: `${slug}.txt`,
      mimeType: 'text/plain',
      sourceKind: 'reference',
      scope: 'temporary',
      conversationId: rawConversationId,
      storagePath: null,
      citationReference: rawCitation ? rawCitation.slice(0, 600) : null,
      fileSizeBytes: buffer.length,
      checksumSha256: checksum,
      status: 'processing',
      errorMessage: null,
      chunkCount: 0,
      uploadedBy: req.session!.sub,
      indexedAt: null,
    });

    try {
      const pages = [{ page: 1, section: 'Referencia temporal del chat', text: safeContent }];
      const chunks = chunkExtractedPages(pages);
      const embeddings = await embedTextsWithAnythingLLM(chunks.map((c) => c.content));
      const enrichedChunks = chunks.map((c, idx) => ({
        ...c,
        embedding: embeddings?.[idx],
      }));

      store.replaceChunksForDocument(doc.id, enrichedChunks);
      const updated = store.updateDocument(doc.id, {
        status: 'ready',
        chunkCount: enrichedChunks.length,
        indexedAt: new Date().toISOString(),
      });

      const user = store.findUserById(req.session!.sub);
      const assignedWorkspace = user?.workspaceId ? store.findWorkspaceById(user.workspaceId) : undefined;
      const targetWorkspaceSlug = assignedWorkspace?.slug ?? config.anythingLLM.chatModel;
      const sync =
        config.anythingLLM.baseUrl && config.anythingLLM.apiKey
          ? await syncTemporaryDocumentToWorkspace(updated!, targetWorkspaceSlug)
          : { total: 0, synced: 0, failed: 0, errors: [] };

      res.status(201).json({
        document: sanitizeDocForUser(store.findDocumentById(doc.id)!),
        sync,
      });
    } catch (err) {
      console.error('[sources/reference] Error guardando referencia temporal:', err);
      store.deleteDocument(doc.id);
      res.status(500).json({ error: 'No fue posible guardar la referencia temporal.' });
    }
  });

  // Eliminar una fuente temporal agregada por el usuario actual (incluyendo su copia temporal en AnythingLLM)
  app.delete('/api/sources/:id', requireUser, async (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Fuente no encontrada.' });
      return;
    }
    if ((doc.scope ?? 'permanent') !== 'temporary') {
      res.status(403).json({
        error: 'Las fuentes permanentes del workspace solo pueden ser eliminadas por un administrador.',
      });
      return;
    }
    if (doc.uploadedBy !== req.session!.sub) {
      res.status(403).json({ error: 'Solo puedes eliminar las fuentes temporales que tú agregaste.' });
      return;
    }
    const removed = store.deleteDocument(doc.id);
    deleteStoredFile(removed?.storagePath);

    if (doc.anythingLLMDocPath) {
      const slug = doc.anythingLLMWorkspaceSlug || config.anythingLLM.chatModel;
      await removeDocumentFromWorkspace(slug, doc.anythingLLMDocPath, Boolean(doc.anythingLLMPinned));
      await removeAnythingLLMDocuments([doc.anythingLLMDocPath]);
    }
    res.json({ ok: true });
  });

  // Conversaciones del funcionario autenticado
  app.get('/api/conversations', requireUser, (req: AuthedRequest, res) => {
    const conversations = store.listConversationsByUser(req.session!.sub);
    res.json({ conversations });
  });

  app.post('/api/conversations', requireUser, (req: AuthedRequest, res) => {
    const title = typeof req.body?.title === 'string' ? sanitizeTextInput(req.body.title) : 'Nueva conversación';
    const conversation = store.createConversation(req.session!.sub, title || 'Nueva conversación');
    res.status(201).json({ conversation });
  });

  app.get('/api/conversations/:id/messages', requireUser, (req: AuthedRequest, res) => {
    const convo = store.findConversationById(req.params.id);
    if (!convo || convo.userId !== req.session!.sub) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const messages = store.listMessagesByConversation(convo.id);
    res.json({ conversation: convo, messages });
  });

  app.delete('/api/conversations/:id', requireUser, async (req: AuthedRequest, res) => {
    const result = store.deleteConversation(req.params.id, req.session!.sub);
    if (!result.deleted) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    for (const filePath of result.tempStoragePaths) {
      deleteStoredFile(filePath);
    }
    const pathsToRemove: string[] = [];
    for (const remote of result.tempAnythingLLMDocs) {
      const slug = remote.workspaceSlug || config.anythingLLM.chatModel;
      await removeDocumentFromWorkspace(slug, remote.docPath, remote.pinned);
      pathsToRemove.push(remote.docPath);
    }
    if (pathsToRemove.length > 0) {
      await removeAnythingLLMDocuments(pathsToRemove);
    }
    res.json({ ok: true });
  });

  // Chat RAG con streaming SSE (adjunta fuentes temporales sin modificar el workspace permanente)
  app.post('/api/conversations/:id/messages', requireUser, chatLimiter, async (req: AuthedRequest, res) => {
    const convo = store.findConversationById(req.params.id);
    if (!convo || convo.userId !== req.session!.sub) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }

    const parsed = chatMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Mensaje inválido.' });
      return;
    }

    const userId = req.session!.sub;
    const user = store.findUserById(userId);
    const assignedWorkspace = user?.workspaceId ? store.findWorkspaceById(user.workspaceId) : undefined;
    const targetWorkspaceSlug = assignedWorkspace?.slug ?? config.anythingLLM.chatModel;

    const question = sanitizeTextInput(parsed.data.content);
    const requestedDocIds: string[] | undefined = Array.isArray(req.body?.documentIds)
      ? req.body.documentIds.filter((id: unknown): id is string => typeof id === 'string')
      : undefined;

    // Filtrar estrictamente los documentos permitidos para este usuario
    const accessibleDocs = store.listDocuments().filter((d) => {
      if (d.status !== 'ready') return false;
      if ((d.scope ?? 'permanent') === 'temporary') {
        return d.uploadedBy === userId;
      }
      return true;
    });
    const accessibleMap = new Map(accessibleDocs.map((d) => [d.id, d]));

    const effectiveDocIds =
      requestedDocIds === undefined
        ? accessibleDocs.map((d) => d.id)
        : requestedDocIds.filter((id) => accessibleMap.has(id));

    const selectedTempDocs = effectiveDocIds
      .map((id) => accessibleMap.get(id))
      .filter((d): d is DocumentRecord => Boolean(d && d.scope === 'temporary'));

    const hasLocalSources = effectiveDocIds.length > 0;
    const hasWorkspaceSources = Boolean(config.anythingLLM.baseUrl && config.anythingLLM.apiKey);
    const history = store.listMessagesByConversation(convo.id);

    // Guardar mensaje del usuario inmediatamente
    const userMessage = store.addMessage({
      conversationId: convo.id,
      role: 'user',
      content: question,
      sources: [],
    });

    if (history.length === 0) {
      store.updateConversationTitle(convo.id, question.slice(0, 64));
    }

    // Configurar encabezados SSE
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    sendEvent('userMessage', { message: userMessage });

    if (!hasLocalSources && !hasWorkspaceSources) {
      const assistantMessage = store.addMessage({
        conversationId: convo.id,
        role: 'assistant',
        content:
          'No hay fuentes disponibles para consultar. Agrega una fuente temporal en el chat o solicita al administrador cargar documentos en el workspace.',
        sources: [],
      });
      sendEvent('done', { message: assistantMessage });
      res.end();
      return;
    }

    sendEvent('status', {
      message:
        selectedTempDocs.length > 0
          ? `Consultando el workspace y ${selectedTempDocs.length} archivo(s) temporal(es)...`
          : hasLocalSources
            ? 'Consultando el workspace de AnythingLLM y las fuentes seleccionadas...'
            : 'Consultando las fuentes del workspace de AnythingLLM...',
    });

    try {
      // Si hay documentos temporales seleccionados que aún no estaban adheridos al workspace de AnythingLLM
      // (p. ej. subidos antes de esta mejora o tras un fallo temporal), adherirlos en su formato original ahora.
      const unsyncedTempDocs: DocumentRecord[] = [];
      if (hasWorkspaceSources && selectedTempDocs.length > 0) {
        for (const tempDoc of selectedTempDocs) {
          if (!tempDoc.anythingLLMDocPath || tempDoc.anythingLLMWorkspaceSlug !== targetWorkspaceSlug) {
            const syncRes = await syncTemporaryDocumentToWorkspace(tempDoc, targetWorkspaceSlug);
            if (syncRes.failed > 0) {
              unsyncedTempDocs.push(tempDoc);
            }
          }
        }
      }

      const contextResult = await getDocumentContextForPrompt(question, effectiveDocIds, {
        topK: 14,
      });
      const localSources = contextResult.citations;
      let combinedSources: SourceCitation[] = [...localSources];
      sendEvent('sources', { sources: combinedSources });

      // Enviar adjuntos base64 solo como respaldo para temporales que no pudieron adherirse al workspace
      const { attachments } =
        hasWorkspaceSources && unsyncedTempDocs.length > 0
          ? buildTemporaryAttachments(unsyncedTempDocs)
          : { attachments: [] };

      await streamRagAnswer({
        question,
        history,
        sources: localSources,
        contextItems: contextResult.contextItems,
        contextMode: contextResult.mode,
        workspaceSlug: targetWorkspaceSlug,
        sessionId: convo.id,
        attachments,
        signal: controller.signal,
        callbacks: {
          onStatus: (message) => sendEvent('status', { message }),
          onDelta: (text) => sendEvent('delta', { text }),
          onSources: (nativeSources) => {
            const seen = new Set(combinedSources.map((s) => `${s.documentName}:${s.excerpt.slice(0, 80)}`));
            const additions = nativeSources.filter(
              (s) => !seen.has(`${s.documentName}:${s.excerpt.slice(0, 80)}`),
            );
            if (additions.length > 0) {
              combinedSources = [...combinedSources, ...additions];
              sendEvent('sources', { sources: combinedSources });
            }
          },
          onDone: (fullText) => {
            const assistantMessage = store.addMessage({
              conversationId: convo.id,
              role: 'assistant',
              content: fullText,
              sources: combinedSources,
            });
            sendEvent('done', { message: assistantMessage });
            res.end();
          },
          onError: (friendlyMessage) => {
            sendEvent('error', { message: friendlyMessage });
            res.end();
          },
        },
      });
    } catch (err) {
      console.error('[chat] Error inesperado:', err);
      sendEvent('error', {
        message: 'Ocurrió un inconveniente al procesar tu consulta. Intenta nuevamente.',
      });
      res.end();
    }
  });

  // ==========================
  // Panel de administración
  // ==========================
  app.post('/api/admin/login', authLimiter, (req, res) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Credenciales inválidas.' });
      return;
    }

    const adminEmailKey = parsed.data.email.trim().toLowerCase();
    const adminRetryAfter = adminLoginLockout.getRemainingLockSeconds(adminEmailKey);
    if (adminRetryAfter > 0) {
      res.setHeader('Retry-After', String(adminRetryAfter));
      res.status(429).json({
        error: 'Cuenta administrativa bloqueada temporalmente por intentos fallidos. Espera unos minutos.',
      });
      return;
    }

    const admin = store.findAdminByEmail(parsed.data.email);
    const passwordMatches = verifyPassword(
      parsed.data.password,
      admin ? admin.passwordHash : dummyPasswordHash,
    );
    if (!admin || !passwordMatches) {
      const lockState = adminLoginLockout.recordFailure(adminEmailKey);
      store.addAuditLog({
        adminId: null,
        adminEmail: adminEmailKey,
        action: lockState.locked ? 'ADMIN_LOGIN_LOCKED' : 'ADMIN_LOGIN_FAILED',
        targetType: 'admin',
        targetId: null,
        metadata: { reason: 'invalid_credentials' },
        ipAddress: getClientIp(req),
        requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
      });
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    adminLoginLockout.reset(adminEmailKey);

    store.updateAdminLogin(admin.id);
    store.addAuditLog({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_LOGIN',
      targetType: 'admin',
      targetId: admin.id,
      metadata: {},
      ipAddress: getClientIp(req),
      requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
    });

    const token = signToken(
      {
        sub: admin.id,
        kind: 'admin',
        role: admin.role,
        email: admin.email,
        name: admin.fullName,
      },
      config.sessionTtl.adminSec,
    );

    setSessionCookie(res, 'cd_admin_session', token, config.sessionTtl.adminSec * 1000, req);
    res.json({
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        lastLoginAt: admin.lastLoginAt,
      },
      token,
    });
  });

  app.get('/api/admin/me', requireAdmin, (req: AuthedRequest, res) => {
    const admin = store.findAdminById(req.session!.sub);
    if (!admin || !admin.isActive) {
      clearSessionCookie(res, 'cd_admin_session', req);
      res.status(401).json({ error: 'Sesión administrativa no válida.' });
      return;
    }
    res.json({
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        lastLoginAt: admin.lastLoginAt,
      },
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    const { token } = extractToken(req, 'cd_admin_session');
    revokeToken(token);
    clearSessionCookie(res, 'cd_admin_session', req);
    res.json({ ok: true });
  });

  app.get('/api/admin/anythingllm/accepted-file-types', requireAdmin, async (_req, res) => {
    const remoteTypes = await getAcceptedFileTypes();
    res.json({
      permanentExtensions: [...ALLOWED_PERMANENT_EXTENSIONS],
      temporaryExtensions: [...ALLOWED_TEMPORARY_EXTENSIONS],
      anythingLLMTypes: remoteTypes,
    });
  });

  app.get('/api/admin/documents', requireAdmin, (_req, res) => {
    res.json({ documents: store.listDocuments().map(sanitizeDocForAdmin) });
  });

  app.post('/api/admin/documents/sync-anythingllm', requireAdmin, async (req: AuthedRequest, res) => {
    const documents = store
      .listDocuments()
      .filter((document) => document.status === 'ready' && (document.scope ?? 'permanent') === 'permanent');
    const groups = new Map<string, DocumentRecord[]>();
    const invalidWorkspaceDocuments: DocumentRecord[] = [];
    for (const document of documents) {
      const workspaceIds = document.workspaceIds?.length
        ? document.workspaceIds
        : (document.workspaceId ? [document.workspaceId] : []);
      if (workspaceIds.length === 0) {
        const slug = config.anythingLLM.chatModel;
        const group = groups.get(slug) ?? [];
        group.push(document);
        groups.set(slug, group);
        continue;
      }
      let hasValidWorkspace = false;
      for (const workspaceId of workspaceIds) {
        const workspace = store.findWorkspaceById(workspaceId);
        if (!workspace) {
          invalidWorkspaceDocuments.push(document);
          continue;
        }
        hasValidWorkspace = true;
        const group = groups.get(workspace.slug) ?? [];
        if (!group.some((item) => item.id === document.id)) group.push(document);
        groups.set(workspace.slug, group);
      }
      if (!hasValidWorkspace) {
        store.updateDocument(document.id, {
          anythingLLMSyncError: 'Ninguno de los workspaces asignados existe en el almacenamiento local.',
        });
      }
    }

    const results = await Promise.all(
      [...groups.entries()].map(([slug, group]) => syncDocumentsToAnythingLLM(group, slug)),
    );
    const sync = {
      total: documents.length,
      synced: results.reduce((total, result) => total + result.synced, 0),
      failed: results.reduce((total, result) => total + result.failed, 0) + invalidWorkspaceDocuments.length,
      errors: [
        ...results.flatMap((result) => result.errors),
        ...invalidWorkspaceDocuments.map((document) => ({
          documentId: document.id,
          name: document.name,
          error: 'El workspace asignado ya no existe en el almacenamiento local.',
        })),
      ],
    };
    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DOCUMENTS_SYNCED_TO_ANYTHINGLLM',
      targetType: 'workspace',
      targetId: config.anythingLLM.chatModel,
      metadata: { total: sync.total, synced: sync.synced, failed: sync.failed },
      ipAddress: getClientIp(req),
    });
    res.json({ sync });
  });

  // Carga de documento PERMANENTE al workspace en su formato original (PDF, Word, Excel, PowerPoint, etc.)
  app.post('/api/admin/documents', requireAdmin, uploadLimiter, uploadPermanent.single('file'), async (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: `Selecciona un archivo válido: ${PERMANENT_FORMAT_LABEL}.` });
      return;
    }

    const sigCheck = validateFileSignature(file.buffer, getNormalizedExtension(file.originalname));
    if (!sigCheck.ok) {
      store.addAuditLog({
        adminId: req.session!.sub,
        adminEmail: req.session!.email ?? null,
        action: 'DOCUMENT_UPLOAD_BLOCKED',
        targetType: 'document',
        targetId: null,
        metadata: { filename: sanitizeOriginalFilename(file.originalname), reason: sigCheck.reason },
        ipAddress: getClientIp(req),
        requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
      });
      res.status(400).json({ error: sigCheck.reason ?? 'Firma de archivo no válida.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawWorkspaceIds = Array.isArray(body.workspaceIds)
      ? body.workspaceIds.filter((id): id is string =>
          typeof id === 'string' && id.trim().length > 0
        ).map((id) => id.trim())
      : (typeof body.workspaceId === 'string' && body.workspaceId.trim()
        ? [body.workspaceId.trim()]
        : []);
    const workspaceIds: string[] = Array.from(new Set(rawWorkspaceIds));
    const targetWorkspaces = workspaceIds
      .map((workspaceId) => store.findWorkspaceById(workspaceId))
      .filter((workspace): workspace is WorkspaceRecord => Boolean(workspace));
    if (workspaceIds.length !== targetWorkspaces.length) {
      res.status(404).json({ error: 'Uno o más workspaces seleccionados no existen.' });
      return;
    }

    const safeFilename = sanitizeOriginalFilename(file.originalname);
    const displayName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? sanitizeTextInput(req.body.name)
        : safeFilename.replace(/\.[^.]+$/, '');

    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const existing = store.findDocumentByChecksum(checksum);
    if (existing && (existing.scope ?? 'permanent') === 'permanent') {
      const assignments = Array.from(new Set([
        ...(existing.workspaceIds ?? (existing.workspaceId ? [existing.workspaceId] : [])),
        ...workspaceIds,
      ]));
      const needsBinaryRestore =
        !readStoredFile(existing.storagePath) ||
        isSyntheticTxtDocPath(existing.anythingLLMDocPath, existing.id);
      const nextMimeType = resolveMimeType(safeFilename, file.mimetype);
      const nextSourceKind = detectSourceKind(safeFilename);
      const nextStoragePath = needsBinaryRestore
        ? saveUploadedFile(file.buffer, safeFilename, 'permanent')
        : existing.storagePath;

      const updatedExisting = store.updateDocument(existing.id, {
        originalFilename: safeFilename,
        mimeType: nextMimeType,
        sourceKind: nextSourceKind,
        storagePath: nextStoragePath,
        workspaceIds: assignments,
        workspaceId: assignments[0] ?? null,
      })!;

      const syncResults = await Promise.all(
        (targetWorkspaces.length > 0 ? targetWorkspaces : [{ slug: config.anythingLLM.chatModel }]).map(
          (workspace) => syncDocumentsToAnythingLLM([updatedExisting], workspace.slug),
        ),
      );
      const sync = {
        total: syncResults.reduce((total, result) => total + result.total, 0),
        synced: syncResults.reduce((total, result) => total + result.synced, 0),
        failed: syncResults.reduce((total, result) => total + result.failed, 0),
        errors: syncResults.flatMap((result) => result.errors),
      };
      res.status(200).json({ document: sanitizeDocForAdmin(store.findDocumentById(existing.id)!), sync });
      return;
    }

    const mimeType = resolveMimeType(safeFilename, file.mimetype);
    const sourceKind = detectSourceKind(safeFilename);
    const storagePath = saveUploadedFile(file.buffer, safeFilename, 'permanent');

    const doc = store.createDocument({
      name: displayName,
      originalFilename: safeFilename,
      mimeType,
      sourceKind,
      scope: 'permanent',
      storagePath,
      workspaceId: targetWorkspaces[0]?.id ?? null,
      workspaceIds,
      fileSizeBytes: file.size,
      checksumSha256: checksum,
      status: 'processing',
      errorMessage: null,
      chunkCount: 0,
      uploadedBy: req.session!.sub,
      indexedAt: null,
    });

    try {
      let enrichedChunks: Array<{
        chunkIndex: number;
        content: string;
        page: number | null;
        section: string | null;
        tokenCount: number;
        embedding?: number[];
      }> = [];

      if (supportsLocalTextExtraction(safeFilename)) {
        const pages = await extractTextFromBuffer(file.buffer, mimeType, safeFilename);
        if (pages.length === 0 && getNormalizedExtension(safeFilename) === '.pdf') {
          // Conservamos el archivo original igualmente porque AnythingLLM puede aplicar OCR/parseo avanzado
          const note = `PDF original "${safeFilename}" almacenado para procesamiento e indexación en AnythingLLM.`;
          enrichedChunks = [
            {
              chunkIndex: 0,
              page: 1,
              section: 'Archivo original',
              tokenCount: Math.max(1, Math.ceil(note.length / 4)),
              content: note,
            },
          ];
        } else if (pages.length > 0) {
          const chunks = chunkExtractedPages(pages);
          const embeddings = await embedTextsWithAnythingLLM(chunks.map((c) => c.content));
          enrichedChunks = chunks.map((c, idx) => ({
            ...c,
            embedding: embeddings?.[idx],
          }));
        }
      }

      if (enrichedChunks.length === 0) {
        const note = `Documento permanente en formato original ${sourceKind.toUpperCase()} ("${safeFilename}"). Conservado íntegro y enviado a AnythingLLM para lectura e indexación completa.`;
        enrichedChunks = [
          {
            chunkIndex: 0,
            page: 1,
            section: 'Archivo original',
            tokenCount: Math.max(1, Math.ceil(note.length / 4)),
            content: note,
          },
        ];
      }

      store.replaceChunksForDocument(doc.id, enrichedChunks);
      const updated = store.updateDocument(doc.id, {
        status: 'ready',
        chunkCount: enrichedChunks.length,
        indexedAt: new Date().toISOString(),
      });

      const targetSyncWorkspaces = targetWorkspaces.length > 0
        ? targetWorkspaces
        : [{ slug: config.anythingLLM.chatModel }];
      const syncResults = await Promise.all(
        targetSyncWorkspaces.map((workspace) =>
          syncDocumentsToAnythingLLM([updated!], workspace.slug),
        ),
      );
      const sync = {
        total: syncResults.reduce((total, result) => total + result.total, 0),
        synced: syncResults.reduce((total, result) => total + result.synced, 0),
        failed: syncResults.reduce((total, result) => total + result.failed, 0),
        errors: syncResults.flatMap((result) => result.errors),
      };

      store.addAuditLog({
        adminId: req.session!.sub,
        adminEmail: req.session!.email ?? null,
        action: 'DOCUMENT_UPLOADED',
        targetType: 'document',
        targetId: doc.id,
        metadata: {
          name: doc.name,
          format: sourceKind,
          scope: 'permanent',
          workspaceSlugs: targetSyncWorkspaces.map((workspace) => workspace.slug),
          chunks: enrichedChunks.length,
          anythingLLMSynced: sync.failed === 0,
        },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ document: sanitizeDocForAdmin(updated!), sync });
    } catch (err) {
      console.error('[documents/upload] Error indexando:', err);
      const updated = store.updateDocument(doc.id, {
        status: 'failed',
        errorMessage: 'No fue posible procesar el archivo. Verifica que no esté corrupto o protegido con contraseña.',
      });
      res.status(500).json({ error: updated?.errorMessage, document: updated ? sanitizeDocForAdmin(updated) : undefined });
    }
  });

  app.post(
    '/api/admin/bibliography/import',
    requireAdmin,
    bibliographyUpload.single('file'),
    async (req: AuthedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Selecciona un archivo CSV válido.' });
        return;
      }

      const text = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
      const rows = parseCsvRows(text);
      if (rows.length < 2) {
        res.status(400).json({ error: 'El CSV no contiene referencias bibliográficas.' });
        return;
      }

      const headers = rows[0].map((header) => header.trim());
      const columnIndex = (name: string) => headers.findIndex((header) => header === name);
      const referenceIndex = columnIndex('Referencia / Documento');
      const entityIndex = columnIndex('Entidad / Fuente');
      const summaryIndex = columnIndex('Resumen (máx. 150 caracteres)');
      const urlIndex = columnIndex('Ruta Oficial (URL)');

      if ([referenceIndex, entityIndex, summaryIndex, urlIndex].some((index) => index < 0)) {
        res.status(400).json({
          error:
            'El CSV debe contener las columnas: Referencia / Documento, Entidad / Fuente, Resumen (máx. 150 caracteres) y Ruta Oficial (URL).',
        });
        return;
      }

      let imported = 0;
      let skipped = 0;
      const importedNames: string[] = [];
      const documentsToSync: DocumentRecord[] = [];

      for (const values of rows.slice(1)) {
        if (values.every((value) => !value.trim())) continue;

        const title = (values[referenceIndex] ?? '').trim();
        const entity = (values[entityIndex] ?? '').trim();
        const summary = (values[summaryIndex] ?? '').trim();
        const url = (values[urlIndex] ?? '').trim();
        if (!title || !summary || !url) {
          skipped += 1;
          continue;
        }

        const buffer = Buffer.from(
          `Referencia: ${title}\nEntidad o fuente: ${entity}\nResumen: ${summary}\nRuta oficial: ${url}`,
          'utf8',
        );
        const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
        if (store.findDocumentByChecksum(checksum)) {
          skipped += 1;
          continue;
        }

        const slug =
          title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 48) || 'referencia';

        const citationReference = `${entity}${entity ? '. ' : ''}${title}. Ruta oficial: ${url}`;
        const doc = store.createDocument({
          name: title,
          originalFilename: `${slug}.txt`,
          mimeType: 'text/plain',
          sourceKind: 'reference',
          citationReference,
          fileSizeBytes: buffer.length,
          checksumSha256: checksum,
          status: 'processing',
          errorMessage: null,
          chunkCount: 0,
          uploadedBy: req.session!.sub,
          indexedAt: null,
        });

        try {
          const chunks = chunkExtractedPages([
            {
              page: 1,
              section: 'Bibliografía',
              text: `Referencia: ${title}\nEntidad o fuente: ${entity}\nResumen: ${summary}\nRuta oficial: ${url}`,
            },
          ]);
          const embeddings = await embedTextsWithAnythingLLM(chunks.map((chunk) => chunk.content));
          const enrichedChunks = chunks.map((chunk, index) => ({
            ...chunk,
            embedding: embeddings?.[index],
          }));
          store.replaceChunksForDocument(doc.id, enrichedChunks);
          const updated = store.updateDocument(doc.id, {
            status: 'ready',
            chunkCount: enrichedChunks.length,
            indexedAt: new Date().toISOString(),
          });
          if (updated) documentsToSync.push(updated);
          imported += 1;
          importedNames.push(title);
        } catch (err) {
          console.error('[bibliography/import] Error indexando referencia:', err);
          store.deleteDocument(doc.id);
          skipped += 1;
        }
      }

      const sync = await syncDocumentsToAnythingLLM(documentsToSync);
      store.addAuditLog({
        adminId: req.session!.sub,
        adminEmail: req.session!.email ?? null,
        action: 'BIBLIOGRAPHY_IMPORTED',
        targetType: 'bibliography',
        targetId: null,
        metadata: {
          imported,
          skipped,
          fileName: file.originalname,
          anythingLLMSynced: sync.synced,
          anythingLLMSyncFailed: sync.failed,
        },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ imported, skipped, names: importedNames, sync });
    },
  );

  app.delete('/api/admin/documents/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Documento no encontrado.' });
      return;
    }

    const removed = store.deleteDocument(doc.id);
    deleteStoredFile(removed?.storagePath);

    if (doc.anythingLLMDocPath) {
      const workspaceIds = doc.workspaceIds?.length
        ? doc.workspaceIds
        : (doc.workspaceId ? [doc.workspaceId] : []);
      if (workspaceIds.length > 0) {
        for (const workspaceId of workspaceIds) {
          const workspace = store.findWorkspaceById(workspaceId);
          if (workspace) {
            await removeDocumentFromWorkspace(
              workspace.slug,
              doc.anythingLLMDocPath,
              Boolean(doc.anythingLLMPinned),
            );
          }
        }
      } else if (doc.anythingLLMWorkspaceSlug || config.anythingLLM.chatModel) {
        await removeDocumentFromWorkspace(
          doc.anythingLLMWorkspaceSlug || config.anythingLLM.chatModel,
          doc.anythingLLMDocPath,
          Boolean(doc.anythingLLMPinned),
        );
      }
      await removeAnythingLLMDocuments([doc.anythingLLMDocPath]);
    }

    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DOCUMENT_DELETED',
      targetType: 'document',
      targetId: doc.id,
      metadata: { name: doc.name, scope: doc.scope ?? 'permanent' },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ users: store.listUsers() });
  });

  app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
    res.json({ logs: store.listAuditLogs(150) });
  });

  app.get('/api/admin/audit-logs/verify', requireAdmin, (req: AuthedRequest, res) => {
    const verification = store.verifyAuditLogChain();
    res.json({
      ...verification,
      verifiedAt: new Date().toISOString(),
      requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
    });
  });

  app.get('/api/admin/documents/:id/verify-integrity', requireAdmin, (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Documento no encontrado.' });
      return;
    }
    const storedBuffer = readStoredFile(doc.storagePath);
    if (!storedBuffer) {
      res.json({
        documentId: doc.id,
        name: doc.name,
        storedFilePresent: false,
        registeredSha256: doc.checksumSha256,
        computedSha256: null,
        integrityValid: false,
        verifiedAt: new Date().toISOString(),
      });
      return;
    }
    const computedSha256 = crypto.createHash('sha256').update(storedBuffer).digest('hex');
    const integrityValid = safeEqualHex(doc.checksumSha256, computedSha256);

    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DOCUMENT_INTEGRITY_VERIFIED',
      targetType: 'document',
      targetId: doc.id,
      metadata: { integrityValid, name: doc.name },
      ipAddress: getClientIp(req),
      requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
    });

    res.json({
      documentId: doc.id,
      name: doc.name,
      storedFilePresent: true,
      registeredSha256: doc.checksumSha256,
      computedSha256,
      integrityValid,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/export', requireAdmin, exportLimiter, (req: AuthedRequest, res) => {
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const users = store.listUsers();
    const userMap = new Map(users.map((u) => [u.id, u]));
    const conversations = store.listAllConversations();

    const rows = conversations.flatMap((convo) => {
      const user = userMap.get(convo.userId);
      const msgs = store.listMessagesByConversation(convo.id);
      return msgs.map((m) => ({
        conversationId: convo.id,
        conversationTitle: convo.title,
        userName: user?.fullName ?? 'Desconocido',
        documentType: user?.documentType ?? '',
        documentNumber: user?.documentNumber ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
        entity: user?.entity ?? '',
        position: user?.position ?? '',
        role: m.role,
        content: m.content,
        sources: m.sources.map((s) => `${s.documentName}${s.page ? ` (pág. ${s.page})` : ''}`).join(' | '),
        createdAt: m.createdAt,
      }));
    });

    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'CONVERSATIONS_EXPORTED',
      targetType: 'conversation',
      targetId: null,
      metadata: { format, rows: rows.length },
      ipAddress: getClientIp(req),
      requestId: (req as AuthedRequest & { requestId?: string }).requestId ?? null,
    });

    if (format === 'csv') {
      const headers = [
        'conversationId',
        'conversationTitle',
        'userName',
        'documentType',
        'documentNumber',
        'email',
        'phone',
        'entity',
        'position',
        'role',
        'content',
        'sources',
        'createdAt',
      ];
      const csv = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escapeCsvCell((r as Record<string, unknown>)[h] ?? '')).join(',')),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="conversaciones-auditoria.csv"');
      res.send('\uFEFF' + csv);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conversaciones-auditoria.json"');
    res.json({ exportedAt: new Date().toISOString(), totalMessages: rows.length, messages: rows });
  });

  // Error handler for Multer / JSON (oculta detalles internos en producción)
  app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const requestId = (req as AuthedRequest & { requestId?: string }).requestId ?? null;
    console.error(`[server${requestId ? `:${requestId}` : ''}]`, err.message);
    res.status(400).json({
      error: config.isProd ? 'No se pudo procesar la solicitud.' : (err.message || 'Error procesando la solicitud.'),
      requestId,
    });
  });

  // Vite middleware en dev / estáticos en prod
  if (config.isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      ...(disableHmr
        ? {
            plugins: [
              {
                name: 'disable-hmr-client-connect',
                enforce: 'post' as const,
                transform(code: string, id: string) {
                  if (id.includes('/vite/dist/client/client.mjs')) {
                    return code.replace(
                      /let wsTransport = createWebSocketModuleRunnerTransport\([\s\S]*?wsTransport\.send\(data\);\s*\}\s*\};/,
                      'return { async connect() {}, async disconnect() {}, async send() {} };',
                    );
                  }
                  return null;
                },
              },
            ],
          }
        : {}),
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[consulta-documental] Servidor activo en http://localhost:${config.port} (modo: ${
        config.anythingLLM.baseUrl ? 'AnythingLLM' : 'Preview híbrido'
      })`,
    );
  });
}

startServer().catch((err) => {
  console.error('Error fatal al iniciar el servidor:', err);
  process.exit(1);
});
