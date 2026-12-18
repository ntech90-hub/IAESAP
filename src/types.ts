export type DocumentType = 'CC' | 'CE' | 'TI' | 'PA' | 'PEP' | 'PPT' | 'NIT';
export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'needs_ocr' | 'failed';

export interface UserProfile {
  id: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  entity: string;
  position: string;
  consentAcceptedAt: string;
  consentIp: string;
  consentVersion: string;
  createdAt: string;
}

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'superadmin' | 'admin';
  lastLoginAt: string | null;
}

export interface ConversationItem {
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

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources: SourceCitation[];
  createdAt: string;
}

export interface ReadyDocument {
  id: string;
  name: string;
  originalFilename: string;
  mimeType?: string;
  sourceKind?: 'pdf' | 'docx' | 'doc' | 'xlsx' | 'md' | 'txt' | 'reference';
  citationReference?: string | null;
  fileSizeBytes?: number;
  chunkCount: number;
  indexedAt: string | null;
  uploadedBy?: string;
  anythingLLMSyncError?: string | null;
}

export interface AnythingLLMSyncResult {
  total: number;
  synced: number;
  failed: number;
  errors: Array<{ documentId: string; name: string; error: string }>;
}

export interface DocumentChunkItem {
  id: string;
  chunkIndex: number;
  page: number | null;
  section: string | null;
  tokenCount: number;
  content: string;
}

export interface AdminDocument {
  id: string;
  name: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  status: DocumentStatus;
  errorMessage: string | null;
  chunkCount: number;
  uploadedByName?: string;
  indexedAt: string | null;
  anythingLLMDocPath?: string | null;
  anythingLLMSyncedAt?: string | null;
  anythingLLMSyncError?: string | null;
  workspaceId?: string | null;
  createdAt: string;
}

export interface AdminWorkspace {
  id: string;
  slug: string;
  name: string;
  description?: string;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  adminEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}
