export type DocumentType = 'CC' | 'CE' | 'TI' | 'PA' | 'PEP' | 'PPT' | 'NIT';
export type MessageRole = 'user' | 'assistant' | 'system';
export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'needs_ocr' | 'failed';
export type AdminRole = 'superadmin' | 'admin';
export type DocumentScope = 'permanent' | 'temporary';
export type DocumentSourceKind =
  | 'pdf'
  | 'docx'
  | 'doc'
  | 'xlsx'
  | 'xls'
  | 'pptx'
  | 'ppt'
  | 'csv'
  | 'md'
  | 'txt'
  | 'html'
  | 'json'
  | 'xml'
  | 'rtf'
  | 'odt'
  | 'ods'
  | 'odp'
  | 'epub'
  | 'image'
  | 'reference';

export interface AdminRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  email?: string;
  phone?: string;
  entity: string;
  position: string;
  workspaceId?: string | null;
  consentAcceptedAt: string;
  consentIp: string;
  consentVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface SourceCitation {
  documentId: string;
  documentName: string;
  citationReference?: string | null;
  page: number | null;
  section: string | null;
  score: number;
  excerpt: string;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  sources: SourceCitation[];
  createdAt: string;
}

export interface WorkspaceRecord {
  id: string;
  slug: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  name: string;
  originalFilename: string;
  mimeType: string;
  sourceKind?: DocumentSourceKind;
  scope?: DocumentScope;
  conversationId?: string | null;
  storagePath?: string | null;
  citationReference?: string | null;
  fileSizeBytes: number;
  checksumSha256: string;
  status: DocumentStatus;
  errorMessage: string | null;
  chunkCount: number;
  uploadedBy: string;
  uploadedByName?: string;
  indexedAt: string | null;
  anythingLLMDocPath?: string | null;
  anythingLLMWorkspaceSlug?: string | null;
  anythingLLMPinned?: boolean;
  anythingLLMSyncedAt?: string | null;
  anythingLLMSyncError?: string | null;
  workspaceId?: string | null;
  workspaceIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentChunkRecord {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  page: number | null;
  section: string | null;
  tokenCount: number;
  embedding?: number[];
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  adminId: string | null;
  adminEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  requestId?: string | null;
  afterHours?: boolean;
  prevHash?: string | null;
  entryHash?: string | null;
  createdAt: string;
}

export interface StoreData {
  admins: AdminRecord[];
  users: UserRecord[];
  conversations: ConversationRecord[];
  messages: MessageRecord[];
  documents: DocumentRecord[];
  chunks: DocumentChunkRecord[];
  auditLogs: AuditLogRecord[];
  workspaces: WorkspaceRecord[];
}
