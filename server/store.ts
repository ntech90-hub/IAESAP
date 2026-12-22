import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from './config.ts';
import { hashPassword } from './auth.ts';
import {
  computeAuditEntryHash,
  decryptStorePayload,
  encryptStorePayload,
  isEncryptedStorePayload,
  isOutsideBusinessHoursCot,
  safeEqualHex,
} from './security.ts';
import type {
  AdminRecord,
  AuditLogRecord,
  ConversationRecord,
  DocumentChunkRecord,
  DocumentRecord,
  MessageRecord,
  StoreData,
  UserRecord,
  WorkspaceRecord,
} from './types.ts';

function buildInitialSeed(): StoreData {
  const now = new Date().toISOString();
  const adminId = crypto.randomUUID();

  const doc1Id = crypto.randomUUID();
  const doc2Id = crypto.randomUUID();

  const hasSeedPassword = config.adminSeed.password.length >= 8;
  const admin: AdminRecord | null = hasSeedPassword
    ? {
        id: adminId,
        email: config.adminSeed.email,
        fullName: config.adminSeed.fullName,
        passwordHash: hashPassword(config.adminSeed.password),
        role: 'superadmin',
        isActive: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      }
    : null;
  if (!hasSeedPassword) {
    console.warn(
      '[store] ADMIN_SEED_PASSWORD no está configurado (mín. 8 caracteres). Configura el secreto en las variables de entorno antes de crear el primer administrador.',
    );
  }
  const uploadedByName = admin?.fullName ?? config.adminSeed.fullName;

  const sampleDoc1Chunks: DocumentChunkRecord[] = [
    {
      id: crypto.randomUUID(),
      documentId: doc1Id,
      chunkIndex: 0,
      page: 1,
      section: '1. Objetivo y Alcance',
      tokenCount: 165,
      content:
        'El Proyecto de Modernización de Gestión Documental Municipal tiene como objetivo estandarizar el archivo electrónico, la interoperabilidad de trámites y la trazabilidad de solicitudes ciudadanas en alcaldías y entidades descentralizadas de categorías 3 a 6. La fase piloto cubre las Secretarías de Planeación, Hacienda y Gobierno durante un periodo de seis (6) meses calendario contados a partir del acta de inicio.',
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      documentId: doc1Id,
      chunkIndex: 1,
      page: 2,
      section: '2. Entregables y Cronograma',
      tokenCount: 185,
      content:
        'Los entregables obligatorios se dividen en tres hitos: Hito 1 (Mes 1-2): diagnóstico del archivo físico y matriz de series documentales (TRD). Hito 2 (Mes 3-4): despliegue del repositorio electrónico y capacitación a por lo menos 40 funcionarios por entidad. Hito 3 (Mes 5-6): pruebas de aceptación, auditoría de seguridad informática e informe de cierre técnico.',
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      documentId: doc1Id,
      chunkIndex: 2,
      page: 4,
      section: '4. Niveles de Servicio (SLA) y Soporte',
      tokenCount: 170,
      content:
        'La mesa de ayuda técnica atiende incidentes en horario hábil (lunes a viernes, 8:00 a. m. a 5:30 p. m.). Los incidentes críticos que impidan el acceso al sistema deben responderse en un máximo de 2 horas y resolverse en 8 horas hábiles. Los requerimientos de ajuste menor o consultas funcionales tienen un tiempo de respuesta de hasta 2 días hábiles.',
      createdAt: now,
    },
  ];

  const sampleDoc2Chunks: DocumentChunkRecord[] = [
    {
      id: crypto.randomUUID(),
      documentId: doc2Id,
      chunkIndex: 0,
      page: 1,
      section: '1. Cumplimiento Normativo',
      tokenCount: 175,
      content:
        'Todo tratamiento de datos personales recolectados durante el registro de funcionarios se rige por la Ley 1581 de 2012 y el Decreto Reglamentario 1377 de 2013. Se exige autorización previa, expresa e informada antes de almacenar datos identificativos, dejando constancia de la fecha, hora UTC, versión de la política y dirección IP de origen.',
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      documentId: doc2Id,
      chunkIndex: 1,
      page: 3,
      section: '3. Conservación y Derechos ARCO',
      tokenCount: 180,
      content:
        'Los titulares de los datos pueden ejercer sus derechos de acceso, actualización, rectificación y supresión mediante solicitud escrita dirigida al Oficial de Protección de Datos de la entidad. Las solicitudes de consulta se responden en máximo 10 días hábiles y los reclamos de corrección o supresión en máximo 15 días hábiles. El historial de conversaciones se conserva con fines de auditoría institucional durante 24 meses.',
      createdAt: now,
    },
  ];

  const documents: DocumentRecord[] = [
    {
      id: doc1Id,
      name: 'Lineamientos Técnicos — Gestión Documental Municipal',
      originalFilename: 'lineamientos-gestion-documental.md',
      mimeType: 'text/markdown',
      sourceKind: 'md',
      citationReference: 'Escuela Superior de Administración Pública (ESAP). (2026). Lineamientos técnicos para la modernización de gestión documental municipal (v. 2.1). Bogotá D. C.',
      fileSizeBytes: 18420,
      checksumSha256: crypto.createHash('sha256').update('seed-doc-1').digest('hex'),
      status: 'ready',
      errorMessage: null,
      chunkCount: sampleDoc1Chunks.length,
      uploadedBy: adminId,
      uploadedByName,
      indexedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: doc2Id,
      name: 'Guía de Protección de Datos — Ley 1581 de 2012',
      originalFilename: 'guia-ley-1581-2012.md',
      mimeType: 'text/markdown',
      sourceKind: 'reference',
      citationReference: 'Congreso de la República de Colombia. (2012). Ley Estatutaria 1581 de 2012 y Decreto Reglamentario 1377 de 2013 sobre protección de datos personales.',
      fileSizeBytes: 14190,
      checksumSha256: crypto.createHash('sha256').update('seed-doc-2').digest('hex'),
      status: 'ready',
      errorMessage: null,
      chunkCount: sampleDoc2Chunks.length,
      uploadedBy: adminId,
      uploadedByName,
      indexedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const initLogBase = {
    id: crypto.randomUUID(),
    adminId: admin?.id ?? null,
    adminEmail: admin?.email ?? null,
    action: 'SYSTEM_INITIALIZED',
    targetType: 'system',
    targetId: null,
    metadata: { documentsSeeded: documents.length },
    ipAddress: '127.0.0.1',
    requestId: null,
    afterHours: isOutsideBusinessHoursCot(now),
    createdAt: now,
  };
  const initPrevHash = 'GENESIS';

  return {
    admins: admin ? [admin] : [],
    users: [],
    conversations: [],
    messages: [],
    documents,
    chunks: [...sampleDoc1Chunks, ...sampleDoc2Chunks],
    workspaces: [],
    auditLogs: [
      {
        ...initLogBase,
        prevHash: initPrevHash,
        entryHash: computeAuditEntryHash(initLogBase, initPrevHash),
      },
    ],
  };
}

class LocalStore {
  private data: StoreData;
  private filePath: string;

  constructor() {
    this.filePath = path.resolve(process.cwd(), config.dataFile);
    this.data = this.load();
  }

  private load(): StoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const fileContent = fs.readFileSync(this.filePath, 'utf8');
        let raw = fileContent;
        if (isEncryptedStorePayload(fileContent.trim())) {
          if (!config.dataEncryptionKey) {
            throw new Error(
              'El almacenamiento local está cifrado, pero falta DATA_ENCRYPTION_KEY en el entorno.',
            );
          }
          raw = decryptStorePayload(fileContent.trim(), config.dataEncryptionKey);
        }
        const parsed = JSON.parse(raw) as StoreData;
        if (parsed && Array.isArray(parsed.admins) && Array.isArray(parsed.documents)) {
          parsed.documents = parsed.documents.map((doc) => {
            const workspaceIds = Array.from(new Set([
              ...(Array.isArray(doc.workspaceIds) ? doc.workspaceIds : []),
              ...(doc.workspaceId ? [doc.workspaceId] : []),
            ]));
            return {
              ...doc,
              workspaceIds,
              workspaceId: workspaceIds[0] ?? null,
            };
          });
          return {
            ...parsed,
            users: Array.isArray(parsed.users) ? parsed.users : [],
            conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            chunks: Array.isArray(parsed.chunks) ? parsed.chunks : [],
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            workspaces: Array.isArray(parsed.workspaces) ? parsed.workspaces : [],
          };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('DATA_ENCRYPTION_KEY')) {
        throw err;
      }
      console.error('[store] No se pudo leer el archivo existente, recreando seed:', err);
    }
    const seed = buildInitialSeed();
    this.persist(seed);
    return seed;
  }

  private persist(target: StoreData = this.data): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify(target, null, 2);
    const payload =
      config.dataEncryptionKey.length >= 16
        ? encryptStorePayload(serialized, config.dataEncryptionKey)
        : serialized;
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  // Admins
  findAdminByEmail(email: string): AdminRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return this.data.admins.find((a) => a.email === normalized && a.isActive);
  }

  findAdminById(id: string): AdminRecord | undefined {
    return this.data.admins.find((a) => a.id === id);
  }

  updateAdminLogin(id: string): void {
    const admin = this.data.admins.find((a) => a.id === id);
    if (admin) {
      admin.lastLoginAt = new Date().toISOString();
      admin.updatedAt = admin.lastLoginAt;
      this.persist();
    }
  }

  // Users
  upsertUserByDocument(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): {
    user: UserRecord;
    reused: boolean;
  } {
    const normalizedNum = input.documentNumber.trim().toUpperCase();
    const existing = this.data.users.find(
      (u) => u.documentType === input.documentType && u.documentNumber === normalizedNum,
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.fullName = input.fullName;
      if (input.email !== undefined) existing.email = input.email;
      if (input.phone !== undefined) existing.phone = input.phone;
      existing.entity = input.entity;
      existing.position = input.position;
      if (input.workspaceId !== undefined) {
        existing.workspaceId = input.workspaceId;
      }
      existing.consentAcceptedAt = now;
      existing.consentIp = input.consentIp;
      existing.consentVersion = input.consentVersion;
      existing.updatedAt = now;
      this.persist();
      return { user: existing, reused: true };
    }
    const created: UserRecord = {
      id: crypto.randomUUID(),
      ...input,
      documentNumber: normalizedNum,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.push(created);
    this.persist();
    return { user: created, reused: false };
  }

  findUserById(id: string): UserRecord | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  findUserByDocument(documentType: UserRecord['documentType'], documentNumber: string): UserRecord | undefined {
    const normalizedNum = documentNumber.trim().toUpperCase();
    return this.data.users.find(
      (u) => u.documentType === documentType && u.documentNumber.trim().toUpperCase() === normalizedNum,
    );
  }

  findUserByLoginCredentials(
    email: string,
    phone: string,
    documentNumber: string,
  ): UserRecord | undefined {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhoneDigits = phone.replace(/\D/g, '');
    const normalizedDoc = documentNumber.trim().toUpperCase();
    if (!normalizedEmail || !normalizedPhoneDigits || !normalizedDoc) return undefined;

    return this.data.users.find((u) => {
      const savedEmail = (u.email ?? '').trim().toLowerCase();
      const savedPhoneDigits = (u.phone ?? '').replace(/\D/g, '');
      const savedDoc = u.documentNumber.trim().toUpperCase();
      return (
        savedEmail === normalizedEmail &&
        savedPhoneDigits === normalizedPhoneDigits &&
        savedDoc === normalizedDoc
      );
    });
  }

  findLatestConversationByUser(userId: string): ConversationRecord | undefined {
    return this.listConversationsByUser(userId)[0];
  }

  listUsers(): UserRecord[] {
    return [...this.data.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  suggestEntities(query: string): string[] {
    const q = query.trim().toLowerCase();
    const defaults = [
      'Alcaldía Mayor de Bogotá',
      'Alcaldía de Medellín',
      'Alcaldía de Cali',
      'Gobernación de Antioquia',
      'Gobernación de Cundinamarca',
      'Gobernación del Valle del Cauca',
      'Departamento Nacional de Planeación (DNP)',
      'Función Pública',
      'Ministerio de Tecnologías de la Información y las Comunicaciones',
      'Contraloría General de la República',
    ];
    const registered = this.data.users.map((u) => u.entity);
    const unique = Array.from(new Set([...registered, ...defaults]));
    if (!q) return unique.slice(0, 8);
    return unique.filter((e) => e.toLowerCase().includes(q)).slice(0, 8);
  }

  // Conversations
  createConversation(userId: string, title = 'Nueva conversación'): ConversationRecord {
    const now = new Date().toISOString();
    const convo: ConversationRecord = {
      id: crypto.randomUUID(),
      userId,
      title: title.slice(0, 180),
      createdAt: now,
      updatedAt: now,
    };
    this.data.conversations.push(convo);
    this.persist();
    return convo;
  }

  listConversationsByUser(userId: string): ConversationRecord[] {
    return this.data.conversations
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  listAllConversations(): ConversationRecord[] {
    return [...this.data.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  findConversationById(id: string): ConversationRecord | undefined {
    return this.data.conversations.find((c) => c.id === id);
  }

  updateConversationTitle(id: string, title: string): void {
    const convo = this.data.conversations.find((c) => c.id === id);
    if (convo) {
      convo.title = title.slice(0, 180);
      convo.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  listTemporaryDocumentsByConversation(conversationId: string): DocumentRecord[] {
    return this.data.documents.filter(
      (d) => d.scope === 'temporary' && d.conversationId === conversationId,
    );
  }

  deleteConversation(
    id: string,
    userId: string,
  ): {
    deleted: boolean;
    tempStoragePaths: string[];
    tempAnythingLLMDocs: Array<{ docPath: string; workspaceSlug: string | null; pinned: boolean }>;
  } {
    const idx = this.data.conversations.findIndex((c) => c.id === id && c.userId === userId);
    if (idx === -1) return { deleted: false, tempStoragePaths: [], tempAnythingLLMDocs: [] };
    this.data.conversations.splice(idx, 1);
    this.data.messages = this.data.messages.filter((m) => m.conversationId !== id);

    // Limpiar fuentes temporales asociadas exclusivamente a esta conversación
    const tempDocs = this.data.documents.filter(
      (d) => d.scope === 'temporary' && d.conversationId === id,
    );
    const tempDocIds = new Set(tempDocs.map((d) => d.id));
    const tempStoragePaths = tempDocs
      .map((d) => d.storagePath)
      .filter((p): p is string => Boolean(p));
    const tempAnythingLLMDocs = tempDocs
      .filter((d): d is DocumentRecord & { anythingLLMDocPath: string } => Boolean(d.anythingLLMDocPath))
      .map((d) => ({
        docPath: d.anythingLLMDocPath,
        workspaceSlug: d.anythingLLMWorkspaceSlug ?? null,
        pinned: Boolean(d.anythingLLMPinned),
      }));

    if (tempDocIds.size > 0) {
      this.data.documents = this.data.documents.filter((d) => !tempDocIds.has(d.id));
      this.data.chunks = this.data.chunks.filter((c) => !tempDocIds.has(c.documentId));
    }

    this.persist();
    return { deleted: true, tempStoragePaths, tempAnythingLLMDocs };
  }

  // Messages
  addMessage(input: Omit<MessageRecord, 'id' | 'createdAt'>): MessageRecord {
    const now = new Date().toISOString();
    const msg: MessageRecord = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: now,
    };
    this.data.messages.push(msg);
    const convo = this.data.conversations.find((c) => c.id === input.conversationId);
    if (convo) convo.updatedAt = now;
    this.persist();
    return msg;
  }

  listMessagesByConversation(conversationId: string): MessageRecord[] {
    return this.data.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  // Workspaces
  findWorkspaceById(id: string): WorkspaceRecord | undefined {
    return this.data.workspaces.find((w) => w.id === id);
  }

  listWorkspaces(): WorkspaceRecord[] {
    return [...this.data.workspaces].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  createWorkspace(workspace: Omit<WorkspaceRecord, 'id' | 'createdAt' | 'updatedAt'>): WorkspaceRecord {
    const now = new Date().toISOString();
    const created: WorkspaceRecord = {
      id: crypto.randomUUID(),
      ...workspace,
      createdAt: now,
      updatedAt: now,
    };
    this.data.workspaces.push(created);
    this.persist();
    return created;
  }

  updateWorkspace(id: string, patch: Partial<WorkspaceRecord>): WorkspaceRecord | undefined {
    const workspace = this.data.workspaces.find((w) => w.id === id);
    if (!workspace) return undefined;
    Object.assign(workspace, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return workspace;
  }

  deleteWorkspace(id: string): boolean {
    const idx = this.data.workspaces.findIndex((w) => w.id === id);
    if (idx === -1) return false;
    this.data.workspaces.splice(idx, 1);
    // Detach documents from this workspace in both the legacy and multi-workspace fields.
    for (const doc of this.data.documents) {
      const workspaceIds = (doc.workspaceIds ?? (doc.workspaceId ? [doc.workspaceId] : []))
        .filter((workspaceId) => workspaceId !== id);
      doc.workspaceIds = workspaceIds;
      doc.workspaceId = workspaceIds[0] ?? null;
    }
    this.persist();
    return true;
  }

  // Documents
  listDocuments(): DocumentRecord[] {
    return [...this.data.documents]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((doc) => ({
        ...doc,
        uploadedByName: this.findAdminById(doc.uploadedBy)?.fullName ?? 'Administrador',
      }));
  }

  findDocumentById(id: string): DocumentRecord | undefined {
    return this.data.documents.find((d) => d.id === id);
  }

  findDocumentByChecksum(checksum: string): DocumentRecord | undefined {
    return this.data.documents.find((d) => d.checksumSha256 === checksum);
  }

  createDocument(doc: Omit<DocumentRecord, 'id' | 'createdAt' | 'updatedAt'>): DocumentRecord {
    const now = new Date().toISOString();
    const created: DocumentRecord = {
      id: crypto.randomUUID(),
      ...doc,
      createdAt: now,
      updatedAt: now,
    };
    this.data.documents.push(created);
    this.persist();
    return created;
  }

  updateDocument(id: string, patch: Partial<DocumentRecord>): DocumentRecord | undefined {
    const doc = this.data.documents.find((d) => d.id === id);
    if (!doc) return undefined;
    Object.assign(doc, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return doc;
  }

  deleteDocument(id: string): DocumentRecord | undefined {
    const idx = this.data.documents.findIndex((d) => d.id === id);
    if (idx === -1) return undefined;
    const [removed] = this.data.documents.splice(idx, 1);
    this.data.chunks = this.data.chunks.filter((c) => c.documentId !== id);
    this.persist();
    return removed;
  }

  assignDocumentsToWorkspace(documentIds: string[], workspaceId: string): boolean {
    const workspace = this.data.workspaces.find((w) => w.id === workspaceId);
    const docs = documentIds.map((documentId) => this.data.documents.find((doc) => doc.id === documentId));
    if (!workspace || docs.some((doc) => !doc)) return false;
    const now = new Date().toISOString();
    for (const doc of docs) {
      const workspaceIds = Array.from(new Set([
        ...(doc!.workspaceIds ?? (doc!.workspaceId ? [doc!.workspaceId] : [])),
        workspaceId,
      ]));
      doc!.workspaceIds = workspaceIds;
      doc!.workspaceId = workspaceIds[0];
      doc!.updatedAt = now;
    }
    this.persist();
    return true;
  }

  // Chunks
  replaceChunksForDocument(
    documentId: string,
    chunks: Omit<DocumentChunkRecord, 'id' | 'documentId' | 'createdAt'>[],
  ): void {
    const now = new Date().toISOString();
    this.data.chunks = this.data.chunks.filter((c) => c.documentId !== documentId);
    for (const chunk of chunks) {
      this.data.chunks.push({
        id: crypto.randomUUID(),
        documentId,
        createdAt: now,
        ...chunk,
      });
    }
    this.persist();
  }

  getChunksByDocumentId(documentId: string): DocumentChunkRecord[] {
    return this.data.chunks
      .filter((c) => c.documentId === documentId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  getAllReadyChunks(
    documentIds?: string[],
  ): Array<DocumentChunkRecord & { documentName: string; citationReference: string | null }> {
    const allowedSet = Array.isArray(documentIds) ? new Set(documentIds) : null;
    if (allowedSet && allowedSet.size === 0) return [];

    const readyMap = new Map(
      this.data.documents
        .filter((d) => d.status === 'ready' && (!allowedSet || allowedSet.has(d.id)))
        .map((d) => [d.id, { name: d.name, citationReference: d.citationReference ?? null }]),
    );
    return this.data.chunks
      .filter((c) => readyMap.has(c.documentId))
      .map((c) => {
        const meta = readyMap.get(c.documentId)!;
        return { ...c, documentName: meta.name, citationReference: meta.citationReference };
      });
  }

  // Audit Logs (tamper-evident SHA-256 hash chain)
  addAuditLog(input: Omit<AuditLogRecord, 'id' | 'createdAt' | 'prevHash' | 'entryHash' | 'afterHours'>): AuditLogRecord {
    const createdAt = new Date().toISOString();
    const prevLog = this.data.auditLogs[this.data.auditLogs.length - 1];
    const prevHash = prevLog?.entryHash ?? 'GENESIS';
    const base = {
      id: crypto.randomUUID(),
      createdAt,
      requestId: input.requestId ?? null,
      afterHours: isOutsideBusinessHoursCot(createdAt),
      ...input,
    };
    const log: AuditLogRecord = {
      ...base,
      prevHash,
      entryHash: computeAuditEntryHash(base, prevHash),
    };
    this.data.auditLogs.push(log);
    this.persist();
    return log;
  }

  verifyAuditLogChain(): {
    totalEntries: number;
    verifiedEntries: number;
    legacyEntries: number;
    valid: boolean;
    brokenEntryId: string | null;
  } {
    let verifiedEntries = 0;
    let legacyEntries = 0;
    let expectedPrevHash: string | null = null;

    for (const entry of this.data.auditLogs) {
      if (!entry.entryHash) {
        legacyEntries += 1;
        expectedPrevHash = null;
        continue;
      }
      const prevHash = entry.prevHash ?? 'GENESIS';
      if (expectedPrevHash !== null && prevHash !== expectedPrevHash) {
        return {
          totalEntries: this.data.auditLogs.length,
          verifiedEntries,
          legacyEntries,
          valid: false,
          brokenEntryId: entry.id,
        };
      }
      const recomputed = computeAuditEntryHash(entry, prevHash);
      if (!safeEqualHex(entry.entryHash, recomputed)) {
        return {
          totalEntries: this.data.auditLogs.length,
          verifiedEntries,
          legacyEntries,
          valid: false,
          brokenEntryId: entry.id,
        };
      }
      expectedPrevHash = entry.entryHash;
      verifiedEntries += 1;
    }

    return {
      totalEntries: this.data.auditLogs.length,
      verifiedEntries,
      legacyEntries,
      valid: true,
      brokenEntryId: null,
    };
  }

  listAuditLogs(limit = 100): AuditLogRecord[] {
    return [...this.data.auditLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}

export const store = new LocalStore();
