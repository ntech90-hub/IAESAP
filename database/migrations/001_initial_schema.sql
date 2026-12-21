-- =============================================================================
-- Migración 001: Esquema inicial para Chat RAG con Gemma 4 12B + bge-m3
-- Motor: PostgreSQL 16 + pgvector
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE document_type AS ENUM ('CC', 'CE', 'TI', 'PA', 'PEP', 'PPT', 'NIT');
CREATE TYPE message_role AS ENUM ('user', 'assistant', 'system');
CREATE TYPE document_status AS ENUM ('pending', 'processing', 'ready', 'needs_ocr', 'failed');
CREATE TYPE admin_role AS ENUM ('superadmin', 'admin');

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE admins (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(180) NOT NULL,
    full_name       VARCHAR(150) NOT NULL,
    password_hash   TEXT NOT NULL,
    role            admin_role NOT NULL DEFAULT 'admin',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_admins_email UNIQUE (email),
    CONSTRAINT chk_admins_email_format CHECK (email = LOWER(TRIM(email)))
);

CREATE TABLE users (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name            VARCHAR(150) NOT NULL,
    document_type        document_type NOT NULL,
    document_number      VARCHAR(40) NOT NULL,
    entity               VARCHAR(200) NOT NULL,
    position             VARCHAR(150) NOT NULL,
    consent_accepted_at  TIMESTAMPTZ NOT NULL,
    consent_ip           INET NOT NULL,
    consent_version      VARCHAR(20) NOT NULL DEFAULT 'v1.0',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_users_document UNIQUE (document_type, document_number),
    CONSTRAINT chk_users_fullname_len CHECK (CHAR_LENGTH(TRIM(full_name)) >= 3)
);

CREATE TABLE conversations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       VARCHAR(200) NOT NULL DEFAULT 'Nueva conversación',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE messages (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id    UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role               message_role NOT NULL,
    content            TEXT NOT NULL,
    sources            JSONB NOT NULL DEFAULT '[]'::jsonb,
    prompt_tokens      INTEGER,
    completion_tokens  INTEGER,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_messages_sources_array CHECK (jsonb_typeof(sources) = 'array')
);

CREATE TABLE documents (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name               VARCHAR(255) NOT NULL,
    original_filename  VARCHAR(255) NOT NULL,
    mime_type          VARCHAR(120) NOT NULL,
    file_size_bytes    BIGINT NOT NULL CHECK (file_size_bytes > 0),
    checksum_sha256    CHAR(64) NOT NULL,
    status             document_status NOT NULL DEFAULT 'pending',
    error_message      TEXT,
    chunk_count        INTEGER NOT NULL DEFAULT 0 CHECK (chunk_count >= 0),
    uploaded_by        UUID NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
    indexed_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_documents_checksum UNIQUE (checksum_sha256)
);

CREATE TABLE workspaces (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        VARCHAR(120) NOT NULL UNIQUE,
    name        VARCHAR(150) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE document_workspaces (
    document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (document_id, workspace_id)
);

-- IMPORTANTE: La dimensión 1024 corresponde exactamente al modelo bge-m3 en Ollama.
-- Cambiar de modelo/dimensión requiere migración nueva y reindexación completa.
CREATE TABLE document_chunks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index  INTEGER NOT NULL CHECK (chunk_index >= 0),
    content      TEXT NOT NULL,
    page         INTEGER CHECK (page IS NULL OR page >= 1),
    section      VARCHAR(200),
    token_count  INTEGER CHECK (token_count IS NULL OR token_count > 0),
    embedding    vector(1024) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_chunks_doc_index UNIQUE (document_id, chunk_index)
);

CREATE TABLE audit_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id     UUID REFERENCES admins(id) ON DELETE SET NULL,
    action       VARCHAR(80) NOT NULL,
    target_type  VARCHAR(50) NOT NULL,
    target_id    UUID,
    metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address   INET,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_admins_updated_at BEFORE UPDATE ON admins FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_conversations_updated_at BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_documents_updated_at BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_workspaces_updated_at BEFORE UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_users_entity_trgm ON users USING gin (LOWER(entity) gin_trgm_ops);
CREATE INDEX idx_conversations_user_created ON conversations (user_id, created_at DESC);
CREATE INDEX idx_messages_conversation_created ON messages (conversation_id, created_at ASC);
CREATE INDEX idx_documents_status_created ON documents (status, created_at DESC);
CREATE INDEX idx_document_workspaces_workspace ON document_workspaces (workspace_id);
CREATE INDEX idx_chunks_document_id ON document_chunks (document_id);
CREATE INDEX idx_chunks_embedding_hnsw ON document_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX idx_audit_logs_admin_created ON audit_logs (admin_id, created_at DESC);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);

COMMIT;
