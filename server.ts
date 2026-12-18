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
  getClientIp,
  requireAdmin,
  requireUser,
  setSessionCookie,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import {
  adminLoginSchema,
  chatMessageSchema,
  registrationSchema,
  sanitizeTextInput,
} from './server/validators.ts';
import {
  chunkExtractedPages,
  embedTextsWithOllama,
  extractTextFromBuffer,
  retrieveRelevantChunks,
} from './server/rag.ts';
import { streamRagAnswer } from './server/ollama.ts';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.md', '.txt']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploadMaxBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Formato no permitido. Solo se aceptan archivos PDF, DOCX, MD o TXT.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  if (config.corsOrigin) {
    app.use(
      cors({
        origin: config.corsOrigin.split(',').map((o) => o.trim()),
        credentials: true,
      }),
    );
  }

  app.use(express.json({ limit: '1mb' }));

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

  app.use('/api', apiLimiter);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      engine: config.ollama.baseUrl ? 'ollama' : 'hybrid',
      chatModel: config.ollama.chatModel,
      embedModel: config.ollama.embedModel,
      embedDimensions: config.ollama.embedDimensions,
      numCtx: config.ollama.numCtx,
    });
  });

  // Autocompletado público de entidades ya registradas
  app.get('/api/entities', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ entities: store.suggestEntities(q) });
  });

  // Registro obligatorio de funcionario (Ley 1581 de 2012)
  app.post('/api/auth/register', (req, res) => {
    const parsed = registrationSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Revisa los datos ingresados.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const ip = getClientIp(req);
    const { user, reused } = store.upsertUserByDocument({
      fullName: sanitizeTextInput(parsed.data.fullName),
      documentType: parsed.data.documentType,
      documentNumber: sanitizeTextInput(parsed.data.documentNumber),
      entity: sanitizeTextInput(parsed.data.entity),
      position: sanitizeTextInput(parsed.data.position),
      consentAcceptedAt: new Date().toISOString(),
      consentIp: ip,
      consentVersion: config.consentVersion,
    });

    const conversation = store.createConversation(user.id, 'Nueva conversación');
    const token = signToken({
      sub: user.id,
      kind: 'user',
      name: user.fullName,
    });

    setSessionCookie(res, 'cd_user_session', token, 1000 * 60 * 60 * 12);
    res.status(reused ? 200 : 201).json({
      user,
      reused,
      conversation,
      token,
    });
  });

  // Acceso rápido de simulación (crea/reutiliza perfil demo ESAP para explorar el cuaderno)
  app.post('/api/auth/demo', (req, res) => {
    const ip = getClientIp(req);
    const { user, reused } = store.upsertUserByDocument({
      fullName: 'Usuario Simulación ESAP',
      documentType: 'CC',
      documentNumber: '9999999999',
      entity: 'Escuela Superior de Administración Pública (ESAP)',
      position: 'Perfil de demostración',
      consentAcceptedAt: new Date().toISOString(),
      consentIp: ip,
      consentVersion: config.consentVersion,
    });

    const conversation = store.createConversation(user.id, 'Simulación de consulta documental');
    const token = signToken({
      sub: user.id,
      kind: 'user',
      name: user.fullName,
    });

    setSessionCookie(res, 'cd_user_session', token, 1000 * 60 * 60 * 12);
    res.status(reused ? 200 : 201).json({
      user,
      reused,
      conversation,
      token,
    });
  });

  app.get('/api/auth/me', requireUser, (req: AuthedRequest, res) => {
    const user = store.findUserById(req.session!.sub);
    if (!user) {
      clearSessionCookie(res, 'cd_user_session');
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res, 'cd_user_session');
    res.json({ ok: true });
  });

  // Documentos visibles (solo lectura de nombres/estado/referencia para contexto del funcionario)
  app.get('/api/documents', requireUser, (_req, res) => {
    const docs = store
      .listDocuments()
      .filter((d) => d.status === 'ready')
      .map((d) => ({
        id: d.id,
        name: d.name,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sourceKind: d.sourceKind ?? (d.originalFilename.toLowerCase().endsWith('.pdf') ? 'pdf' : 'md'),
        citationReference: d.citationReference ?? null,
        fileSizeBytes: d.fileSizeBytes,
        chunkCount: d.chunkCount,
        indexedAt: d.indexedAt,
        uploadedBy: d.uploadedBy,
      }));
    res.json({ documents: docs });
  });

  // Fragmentos indexados de una fuente para inspección estilo NotebookLM
  app.get('/api/documents/:id/chunks', requireUser, (req, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc || doc.status !== 'ready') {
      res.status(404).json({ error: 'Fuente no encontrada.' });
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
      document: {
        id: doc.id,
        name: doc.name,
        originalFilename: doc.originalFilename,
        sourceKind: doc.sourceKind ?? (doc.originalFilename.toLowerCase().endsWith('.pdf') ? 'pdf' : 'md'),
        citationReference: doc.citationReference ?? null,
        chunkCount: doc.chunkCount,
      },
      chunks,
    });
  });

  // Subir fuente PDF/DOCX/MD/TXT directamente desde el espacio de simulación estilo NotebookLM
  app.post('/api/sources/upload', requireUser, upload.single('file'), async (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Selecciona un archivo válido (PDF, DOCX, MD o TXT).' });
      return;
    }

    const displayName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? sanitizeTextInput(req.body.name)
        : file.originalname.replace(/\.[^.]+$/, '');
    const citationReference =
      typeof req.body?.citationReference === 'string' && req.body.citationReference.trim()
        ? sanitizeTextInput(req.body.citationReference).slice(0, 600)
        : null;

    const ext = path.extname(file.originalname).toLowerCase();
    const sourceKind: 'pdf' | 'docx' | 'md' | 'txt' =
      ext === '.pdf' ? 'pdf' : ext === '.docx' ? 'docx' : ext === '.md' ? 'md' : 'txt';

    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const existing = store.findDocumentByChecksum(checksum);
    if (existing) {
      res.status(409).json({
        error: `Esta fuente ya se encuentra cargada como "${existing.name}".`,
      });
      return;
    }

    const doc = store.createDocument({
      name: displayName,
      originalFilename: file.originalname,
      mimeType: file.mimetype || 'application/octet-stream',
      sourceKind,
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
      const pages = await extractTextFromBuffer(file.buffer, doc.mimeType, doc.originalFilename);
      if (pages.length === 0) {
        store.deleteDocument(doc.id);
        res.status(400).json({
          error: 'El archivo no contiene texto extraíble (si es un PDF escaneado, requiere OCR).',
        });
        return;
      }

      const chunks = chunkExtractedPages(pages);
      const embeddings = await embedTextsWithOllama(chunks.map((c) => c.content));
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

      res.status(201).json({
        document: {
          id: updated!.id,
          name: updated!.name,
          originalFilename: updated!.originalFilename,
          mimeType: updated!.mimeType,
          sourceKind: updated!.sourceKind,
          citationReference: updated!.citationReference ?? null,
          fileSizeBytes: updated!.fileSizeBytes,
          chunkCount: updated!.chunkCount,
          indexedAt: updated!.indexedAt,
          uploadedBy: updated!.uploadedBy,
        },
      });
    } catch (err) {
      console.error('[sources/upload] Error indexando fuente:', err);
      store.deleteDocument(doc.id);
      res.status(500).json({
        error: 'No fue posible procesar el archivo. Verifica que no esté corrupto o protegido con contraseña.',
      });
    }
  });

  // Agregar una referencia bibliográfica con texto o extracto directo
  app.post('/api/sources/reference', requireUser, async (req: AuthedRequest, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? sanitizeTextInput(req.body.title) : '';
    const rawCitation = typeof req.body?.citationReference === 'string' ? sanitizeTextInput(req.body.citationReference) : '';
    const rawContent = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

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
    const existing = store.findDocumentByChecksum(checksum);
    if (existing) {
      res.status(409).json({
        error: `Este contenido ya está guardado como "${existing.name}".`,
      });
      return;
    }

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
      const pages = [{ page: 1, section: 'Referencia bibliográfica', text: safeContent }];
      const chunks = chunkExtractedPages(pages);
      const embeddings = await embedTextsWithOllama(chunks.map((c) => c.content));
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

      res.status(201).json({
        document: {
          id: updated!.id,
          name: updated!.name,
          originalFilename: updated!.originalFilename,
          mimeType: updated!.mimeType,
          sourceKind: updated!.sourceKind,
          citationReference: updated!.citationReference ?? null,
          fileSizeBytes: updated!.fileSizeBytes,
          chunkCount: updated!.chunkCount,
          indexedAt: updated!.indexedAt,
          uploadedBy: updated!.uploadedBy,
        },
      });
    } catch (err) {
      console.error('[sources/reference] Error indexando referencia:', err);
      store.deleteDocument(doc.id);
      res.status(500).json({ error: 'No fue posible guardar la referencia bibliográfica.' });
    }
  });

  // Eliminar una fuente agregada por el usuario actual
  app.delete('/api/sources/:id', requireUser, (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Fuente no encontrada.' });
      return;
    }
    if (doc.uploadedBy !== req.session!.sub) {
      res.status(403).json({ error: 'Solo puedes eliminar las fuentes que tú agregaste.' });
      return;
    }
    store.deleteDocument(doc.id);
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

  app.delete('/api/conversations/:id', requireUser, (req: AuthedRequest, res) => {
    const ok = store.deleteConversation(req.params.id, req.session!.sub);
    if (!ok) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    res.json({ ok: true });
  });

  // Chat RAG con streaming SSE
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

    const question = sanitizeTextInput(parsed.data.content);
    const documentIds = Array.isArray(req.body?.documentIds)
      ? req.body.documentIds.filter((id: unknown): id is string => typeof id === 'string')
      : undefined;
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

    if (documentIds && documentIds.length === 0) {
      const assistantMessage = store.addMessage({
        conversationId: convo.id,
        role: 'assistant',
        content:
          'No hay fuentes seleccionadas en este momento. Activa al menos un archivo PDF o una referencia bibliográfica en el panel izquierdo **Fuentes** para que pueda responder con base en ella.',
        sources: [],
      });
      sendEvent('done', { message: assistantMessage });
      res.end();
      return;
    }

    sendEvent('status', { message: 'Consultando las fuentes seleccionadas...' });

    try {
      const sources = await retrieveRelevantChunks(question, 6, documentIds);
      sendEvent('sources', { sources });

      await streamRagAnswer({
        question,
        history,
        sources,
        signal: controller.signal,
        callbacks: {
          onStatus: (message) => sendEvent('status', { message }),
          onDelta: (text) => sendEvent('delta', { text }),
          onDone: (fullText) => {
            const assistantMessage = store.addMessage({
              conversationId: convo.id,
              role: 'assistant',
              content: fullText,
              sources,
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
  app.post('/api/admin/login', (req, res) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Credenciales inválidas.' });
      return;
    }

    const admin = store.findAdminByEmail(parsed.data.email);
    if (!admin || !verifyPassword(parsed.data.password, admin.passwordHash)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    store.updateAdminLogin(admin.id);
    store.addAuditLog({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_LOGIN',
      targetType: 'admin',
      targetId: admin.id,
      metadata: {},
      ipAddress: getClientIp(req),
    });

    const token = signToken({
      sub: admin.id,
      kind: 'admin',
      role: admin.role,
      email: admin.email,
      name: admin.fullName,
    });

    setSessionCookie(res, 'cd_admin_session', token, 1000 * 60 * 60 * 8);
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
      clearSessionCookie(res, 'cd_admin_session');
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

  app.post('/api/admin/logout', (_req, res) => {
    clearSessionCookie(res, 'cd_admin_session');
    res.json({ ok: true });
  });

  app.get('/api/admin/documents', requireAdmin, (_req, res) => {
    res.json({ documents: store.listDocuments() });
  });

  app.post('/api/admin/documents', requireAdmin, upload.single('file'), async (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Selecciona un archivo válido (PDF, DOCX, MD o TXT).' });
      return;
    }

    const displayName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? sanitizeTextInput(req.body.name)
        : file.originalname.replace(/\.[^.]+$/, '');

    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const existing = store.findDocumentByChecksum(checksum);
    if (existing) {
      res.status(409).json({
        error: `Este documento ya se encuentra cargado como "${existing.name}".`,
      });
      return;
    }

    const doc = store.createDocument({
      name: displayName,
      originalFilename: file.originalname,
      mimeType: file.mimetype || 'application/octet-stream',
      fileSizeBytes: file.size,
      checksumSha256: checksum,
      status: 'processing',
      errorMessage: null,
      chunkCount: 0,
      uploadedBy: req.session!.sub,
      indexedAt: null,
    });

    try {
      const pages = await extractTextFromBuffer(file.buffer, doc.mimeType, doc.originalFilename);
      if (pages.length === 0) {
        const updated = store.updateDocument(doc.id, {
          status: 'needs_ocr',
          errorMessage: 'El archivo no contiene texto extraíble (posiblemente es un documento escaneado).',
        });
        res.status(201).json({ document: updated });
        return;
      }

      const chunks = chunkExtractedPages(pages);
      const embeddings = await embedTextsWithOllama(chunks.map((c) => c.content));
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

      store.addAuditLog({
        adminId: req.session!.sub,
        adminEmail: req.session!.email ?? null,
        action: 'DOCUMENT_UPLOADED',
        targetType: 'document',
        targetId: doc.id,
        metadata: { name: doc.name, chunks: enrichedChunks.length },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ document: updated });
    } catch (err) {
      console.error('[documents/upload] Error indexando:', err);
      const updated = store.updateDocument(doc.id, {
        status: 'failed',
        errorMessage: 'No fue posible procesar el archivo. Verifica que no esté corrupto o protegido con contraseña.',
      });
      res.status(500).json({ error: updated?.errorMessage, document: updated });
    }
  });

  app.delete('/api/admin/documents/:id', requireAdmin, (req: AuthedRequest, res) => {
    const doc = store.findDocumentById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Documento no encontrado.' });
      return;
    }
    store.deleteDocument(doc.id);
    store.addAuditLog({
      adminId: req.session!.sub,
      adminEmail: req.session!.email ?? null,
      action: 'DOCUMENT_DELETED',
      targetType: 'document',
      targetId: doc.id,
      metadata: { name: doc.name },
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

  app.get('/api/admin/export', requireAdmin, (req: AuthedRequest, res) => {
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
    });

    if (format === 'csv') {
      const headers = [
        'conversationId',
        'conversationTitle',
        'userName',
        'documentType',
        'documentNumber',
        'entity',
        'position',
        'role',
        'content',
        'sources',
        'createdAt',
      ];
      const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
      const csv = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escapeCsv(String((r as Record<string, unknown>)[h] ?? ''))).join(',')),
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

  // Error handler for Multer / JSON
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[server]', err.message);
    res.status(400).json({ error: err.message || 'Error procesando la solicitud.' });
  });

  // Vite middleware en dev / estáticos en prod
  if (config.isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[consulta-documental] Servidor activo en http://localhost:${config.port} (modo: ${
        config.ollama.baseUrl ? 'Ollama local' : 'Preview híbrido'
      })`,
    );
  });
}

startServer().catch((err) => {
  console.error('Error fatal al iniciar el servidor:', err);
  process.exit(1);
});
