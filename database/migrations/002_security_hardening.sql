-- =============================================================================
-- Migración 002: Endurecimiento de seguridad, inmutabilidad y RLS
-- Motor: PostgreSQL 16 + pgvector
-- Objetivo: Blindar el acceso a datos contra inyección SQL, escalación de
--           privilegios y alteración de bitácoras de auditoría.
-- Idempotente: Puede reaplicarse sobre esquemas con versión previa de 002.
-- =============================================================================

BEGIN;

-- 1. Alinear columnas de identidad, documentos y bitácora verificable
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email        VARCHAR(180),
    ADD COLUMN IF NOT EXISTS phone        VARCHAR(24),
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL;

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS scope              VARCHAR(20) NOT NULL DEFAULT 'permanent',
    ADD COLUMN IF NOT EXISTS source_kind        VARCHAR(20) NOT NULL DEFAULT 'pdf',
    ADD COLUMN IF NOT EXISTS conversation_id    UUID REFERENCES conversations(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS storage_path       TEXT,
    ADD COLUMN IF NOT EXISTS citation_reference TEXT;

ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS admin_email VARCHAR(180),
    ADD COLUMN IF NOT EXISTS request_id  VARCHAR(64),
    ADD COLUMN IF NOT EXISTS after_hours BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS prev_hash   VARCHAR(64),
    ADD COLUMN IF NOT EXISTS entry_hash  CHAR(64);

-- 2. Restricciones estrictas de integridad y formato (reemplazadas de forma idempotente)
-- O-02: Email normalizado en minúsculas, sin espacios, con dominio y TLD válidos y sin '..'
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_email_normalized;
ALTER TABLE users ADD CONSTRAINT chk_users_email_normalized
    CHECK (
        email IS NULL OR (
            email = LOWER(TRIM(email))
            AND CHAR_LENGTH(email) <= 180
            AND email ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$'
            AND email NOT LIKE '%..%'
            AND LEFT(SPLIT_PART(email, '@', 1), 1) <> '.'
            AND RIGHT(SPLIT_PART(email, '@', 1), 1) <> '.'
        )
    );

-- O-01: Teléfono solo admite '+', dígitos, espacios, paréntesis y guiones, y 10–15 dígitos reales
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_phone_digits;
ALTER TABLE users ADD CONSTRAINT chk_users_phone_digits
    CHECK (
        phone IS NULL OR (
            phone = TRIM(phone)
            AND phone ~ '^\+?[0-9[:space:]()-]{10,20}$'
            AND REGEXP_REPLACE(phone, '[^0-9]', '', 'g') ~ '^[0-9]{10,15}$'
        )
    );

ALTER TABLE documents DROP CONSTRAINT IF EXISTS chk_documents_sha256_hex;
ALTER TABLE documents ADD CONSTRAINT chk_documents_sha256_hex
    CHECK (checksum_sha256 ~ '^[0-9a-f]{64}$');

ALTER TABLE documents DROP CONSTRAINT IF EXISTS chk_documents_scope;
ALTER TABLE documents ADD CONSTRAINT chk_documents_scope
    CHECK (scope IN ('permanent', 'temporary'));

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS chk_audit_entry_hash_hex;
ALTER TABLE audit_logs ADD CONSTRAINT chk_audit_entry_hash_hex
    CHECK (entry_hash IS NULL OR entry_hash ~ '^[0-9a-f]{64}$');

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email)) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_request_id ON audit_logs (request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_documents_scope_convo ON documents (scope, conversation_id);

-- 3. Bitácora de auditoría estrictamente de solo inserción (append-only)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs es inmutable: no se permiten operaciones %', TG_OP
        USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_mutation();

-- 4. Búsqueda vectorial segura con parámetros tipados (sin SQL dinámico; respeta RLS por SECURITY INVOKER)
CREATE OR REPLACE FUNCTION app_search_chunks(
    p_query_embedding vector(1024),
    p_document_ids    UUID[],
    p_limit           INTEGER DEFAULT 8
)
RETURNS TABLE (
    id              UUID,
    document_id     UUID,
    document_name   VARCHAR(255),
    chunk_index     INTEGER,
    page            INTEGER,
    section         VARCHAR(200),
    content         TEXT,
    similarity      DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT
        c.id,
        c.document_id,
        d.name AS document_name,
        c.chunk_index,
        c.page,
        c.section,
        c.content,
        1 - (c.embedding <=> p_query_embedding) AS similarity
    FROM document_chunks c
    INNER JOIN documents d ON d.id = c.document_id
    WHERE d.status = 'ready'
      AND (
          p_document_ids IS NULL
          OR (cardinality(p_document_ids) > 0 AND d.id = ANY(p_document_ids))
      )
    ORDER BY c.embedding <=> p_query_embedding ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 8), 1), 30);
$$;

-- 5. Row Level Security (RLS): aislamiento fail-closed por usuario y rol
-- Expresión segura: NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
-- evita que cadenas vacías o espacios en blanco actúen como usuario autenticado.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- users: el usuario solo ve/actualiza su propio registro; admin/auth_lookup según flujo
DROP POLICY IF EXISTS p_users_self_or_admin ON users;
CREATE POLICY p_users_self_or_admin ON users
    FOR SELECT
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin', 'auth_lookup')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
        )
    );

DROP POLICY IF EXISTS p_users_insert_auth ON users;
CREATE POLICY p_users_insert_auth ON users
    FOR INSERT
    WITH CHECK (
        current_setting('app.current_role', true) IN ('admin', 'superadmin', 'auth_lookup')
    );

DROP POLICY IF EXISTS p_users_update_self_or_admin ON users;
CREATE POLICY p_users_update_self_or_admin ON users
    FOR UPDATE
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
        )
    )
    WITH CHECK (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
        )
    );

-- conversations: estrictamente del usuario dueño o admin
DROP POLICY IF EXISTS p_conversations_owner_or_admin ON conversations;
CREATE POLICY p_conversations_owner_or_admin ON conversations
    FOR ALL
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
        )
    )
    WITH CHECK (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
        )
    );

-- messages: solo mensajes pertenecientes a conversaciones del usuario o admin
DROP POLICY IF EXISTS p_messages_owner_or_admin ON messages;
CREATE POLICY p_messages_owner_or_admin ON messages
    FOR ALL
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND EXISTS (
                SELECT 1 FROM conversations c
                WHERE c.id = messages.conversation_id
                  AND c.user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
            )
        )
    )
    WITH CHECK (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND EXISTS (
                SELECT 1 FROM conversations c
                WHERE c.id = messages.conversation_id
                  AND c.user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
            )
        )
    );

-- documents: permanentes visibles a usuarios autenticados (rol 'user'); temporales solo dueño o admin; anónimo sin acceso
DROP POLICY IF EXISTS p_documents_select ON documents;
CREATE POLICY p_documents_select ON documents
    FOR SELECT
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            scope = 'permanent'
            AND current_setting('app.current_role', true) = 'user'
            AND NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '') IS NOT NULL
        )
        OR (
            scope = 'temporary'
            AND current_setting('app.current_role', true) = 'user'
            AND EXISTS (
                SELECT 1 FROM conversations c
                WHERE c.id = documents.conversation_id
                  AND c.user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
            )
        )
    );

DROP POLICY IF EXISTS p_documents_write_admin ON documents;
CREATE POLICY p_documents_write_admin ON documents
    FOR ALL
    USING (current_setting('app.current_role', true) IN ('admin', 'superadmin'))
    WITH CHECK (current_setting('app.current_role', true) IN ('admin', 'superadmin'));

-- O-03: document_chunks exige explícitamente rol autenticado válido y sigue la visibilidad del documento padre
DROP POLICY IF EXISTS p_chunks_select ON document_chunks;
CREATE POLICY p_chunks_select ON document_chunks
    FOR SELECT
    USING (
        current_setting('app.current_role', true) IN ('admin', 'superadmin')
        OR (
            current_setting('app.current_role', true) = 'user'
            AND NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '') IS NOT NULL
            AND EXISTS (
                SELECT 1 FROM documents d
                WHERE d.id = document_chunks.document_id
                  AND (
                      d.scope = 'permanent'
                      OR (
                          d.scope = 'temporary'
                          AND EXISTS (
                              SELECT 1 FROM conversations c
                              WHERE c.id = d.conversation_id
                                AND c.user_id::text = NULLIF(TRIM(COALESCE(current_setting('app.current_user_id', true), '')), '')
                          )
                      )
                  )
            )
        )
    );

DROP POLICY IF EXISTS p_chunks_write_admin ON document_chunks;
CREATE POLICY p_chunks_write_admin ON document_chunks
    FOR ALL
    USING (current_setting('app.current_role', true) IN ('admin', 'superadmin'))
    WITH CHECK (current_setting('app.current_role', true) IN ('admin', 'superadmin'));

-- audit_logs: inserción solo desde roles de aplicación con contexto definido; lectura solo admin; UPDATE/DELETE bloqueados
DROP POLICY IF EXISTS p_audit_insert ON audit_logs;
CREATE POLICY p_audit_insert ON audit_logs
    FOR INSERT
    WITH CHECK (
        current_setting('app.current_role', true) IN ('user', 'admin', 'superadmin', 'auth_lookup')
    );

DROP POLICY IF EXISTS p_audit_select_admin ON audit_logs;
CREATE POLICY p_audit_select_admin ON audit_logs
    FOR SELECT
    USING (current_setting('app.current_role', true) IN ('admin', 'superadmin'));

-- 6. Rol de mínimo privilegio para ejecución de la aplicación (sin DDL ni borrado/edición de auditoría)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
        CREATE ROLE app_runtime NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
    END IF;
END $$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM app_runtime;
GRANT USAGE ON SCHEMA public TO app_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON users, conversations, messages, documents, document_chunks, workspaces, document_workspaces TO app_runtime;
GRANT SELECT, UPDATE (last_login_at, updated_at) ON admins TO app_runtime;

-- Bitácora estrictamente append-only: revocar todo antes de otorgar solo SELECT e INSERT
REVOKE ALL ON TABLE audit_logs FROM PUBLIC;
REVOKE ALL ON TABLE audit_logs FROM app_runtime;
GRANT SELECT, INSERT ON TABLE audit_logs TO app_runtime;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE audit_logs FROM app_runtime;

REVOKE ALL ON FUNCTION app_search_chunks(vector, UUID[], INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_search_chunks(vector, UUID[], INTEGER) TO app_runtime;

COMMIT;
