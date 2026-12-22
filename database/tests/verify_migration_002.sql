-- =============================================================================
-- Suite de Pruebas de Caja Negra: Migración 002 (BB-01 a BB-13)
-- Motor requerido: PostgreSQL 16 + pgvector (base de datos desechable)
-- Uso:
--   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/001_initial_schema.sql
--   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/002_security_hardening.sql
--   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/002_security_hardening.sql  -- BB-02 idempotencia
--   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/tests/verify_migration_002.sql
-- =============================================================================

\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
    v_admin_id      UUID;
    v_user_a        UUID;
    v_user_b        UUID;
    v_ws_id         UUID;
    v_convo_a       UUID;
    v_convo_b       UUID;
    v_doc_perm      UUID;
    v_doc_pending   UUID;
    v_doc_temp_a    UUID;
    v_count         INTEGER;
    v_scope         TEXT;
    v_ws_after      UUID;
    v_zero_vec      vector(1024) := array_fill(0.01::real, ARRAY[1024])::vector(1024);
BEGIN
    -- Datos base (owner)
    INSERT INTO admins (email, full_name, password_hash, role)
    VALUES ('admin.qa@esap.edu.co', 'Admin QA', 'scrypt:test:test', 'superadmin')
    RETURNING id INTO v_admin_id;

    INSERT INTO workspaces (slug, name) VALUES ('ws-qa', 'Workspace QA') RETURNING id INTO v_ws_id;

    -- BB-04: Email válido e inválidos
    INSERT INTO users (full_name, document_type, document_number, email, phone, entity, position, workspace_id, consent_accepted_at, consent_ip)
    VALUES ('Ana Perez QA', 'CC', '10000001', 'ana.perez@esap.edu.co', '+57 300 123 4567', 'ESAP', 'Analista', v_ws_id, NOW(), '127.0.0.1')
    RETURNING id INTO v_user_a;

    INSERT INTO users (full_name, document_type, document_number, email, phone, entity, position, consent_accepted_at, consent_ip)
    VALUES ('Luis Gomez QA', 'CC', '10000002', 'luis.gomez@esap.edu.co', '(310) 555-7890', 'ESAP', 'Asesor', NOW(), '127.0.0.1')
    RETURNING id INTO v_user_b;

    FOREACH v_scope IN ARRAY ARRAY['ANA@ESAP.EDU.CO', ' ana@esap.edu.co ', 'ana@', 'ana@dominio', 'a..b@esap.edu.co', '.ana@esap.edu.co', 'ana.@esap.edu.co', 'a b@esap.edu.co'] LOOP
        BEGIN
            INSERT INTO users (full_name, document_type, document_number, email, entity, position, consent_accepted_at, consent_ip)
            VALUES ('Bad Email', 'CC', '20000001', v_scope, 'ESAP', 'QA', NOW(), '127.0.0.1');
            RAISE EXCEPTION 'BB-04 FALLÓ: se aceptó email inválido "%"', v_scope;
        EXCEPTION WHEN check_violation THEN
            NULL;
        END;
    END LOOP;
    RAISE NOTICE 'BB-04 PASS: Email normalizado y sintaxis estricta verificada.';

    -- BB-05: Teléfono válido e inválidos (rechaza letras como abc1234567890)
    FOREACH v_scope IN ARRAY ARRAY['abc1234567890', '300-abc-1234', '123456789', '1234567890123456', ' 3001234567 ', '300*123*4567'] LOOP
        BEGIN
            INSERT INTO users (full_name, document_type, document_number, phone, entity, position, consent_accepted_at, consent_ip)
            VALUES ('Bad Phone', 'CC', '20000002', v_scope, 'ESAP', 'QA', NOW(), '127.0.0.1');
            RAISE EXCEPTION 'BB-05 FALLÓ: se aceptó teléfono inválido "%"', v_scope;
        EXCEPTION WHEN check_violation THEN
            NULL;
        END;
    END LOOP;
    RAISE NOTICE 'BB-05 PASS: Teléfono valida caracteres permitidos y rango 10-15 dígitos.';

    -- BB-03: Defaults y FK (workspace ON DELETE SET NULL, conversation ON DELETE CASCADE)
    DELETE FROM workspaces WHERE id = v_ws_id;
    SELECT workspace_id INTO v_ws_after FROM users WHERE id = v_user_a;
    IF v_ws_after IS NOT NULL THEN
        RAISE EXCEPTION 'BB-03 FALLÓ: workspace_id no quedó NULL al borrar workspace';
    END IF;

    INSERT INTO conversations (user_id, title) VALUES (v_user_a, 'Convo A') RETURNING id INTO v_convo_a;
    INSERT INTO conversations (user_id, title) VALUES (v_user_b, 'Convo B') RETURNING id INTO v_convo_b;
    INSERT INTO messages (conversation_id, role, content) VALUES (v_convo_a, 'user', 'Pregunta privada A');

    INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, status, uploaded_by)
    VALUES ('Doc Permanente Ready', 'perm.pdf', 'application/pdf', 100, repeat('a', 64), 'ready', v_admin_id)
    RETURNING id INTO v_doc_perm;
    SELECT scope INTO v_scope FROM documents WHERE id = v_doc_perm;
    IF v_scope <> 'permanent' THEN
        RAISE EXCEPTION 'BB-03 FALLÓ: default scope esperado permanent, recibido %', v_scope;
    END IF;

    INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, status, scope, conversation_id, uploaded_by)
    VALUES ('Doc Temp A', 'temp.pdf', 'application/pdf', 100, repeat('b', 64), 'ready', 'temporary', v_convo_a, v_admin_id)
    RETURNING id INTO v_doc_temp_a;

    -- Verificar borrado en cascada en una conversación descartable
    INSERT INTO conversations (user_id, title) VALUES (v_user_a, 'Convo Temp Cascade') RETURNING id INTO v_ws_id;
    INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, status, scope, conversation_id, uploaded_by)
    VALUES ('Doc Cascade', 'casc.pdf', 'application/pdf', 100, repeat('c', 64), 'ready', 'temporary', v_ws_id, v_admin_id);
    DELETE FROM conversations WHERE id = v_ws_id;
    SELECT COUNT(*) INTO v_count FROM documents WHERE checksum_sha256 = repeat('c', 64);
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'BB-03 FALLÓ: borrar conversación no eliminó el documento ligado';
    END IF;
    RAISE NOTICE 'BB-03 PASS: Defaults y llaves foráneas verificados.';

    -- BB-06: Checksum SHA-256 y scope
    BEGIN
        INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, uploaded_by)
        VALUES ('Bad Hash', 'x.pdf', 'application/pdf', 100, repeat('A', 64), v_admin_id);
        RAISE EXCEPTION 'BB-06 FALLÓ: se aceptó checksum en mayúsculas';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, scope, uploaded_by)
        VALUES ('Bad Scope', 'x.pdf', 'application/pdf', 100, repeat('d', 64), 'public', v_admin_id);
        RAISE EXCEPTION 'BB-06 FALLÓ: se aceptó scope inválido';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    RAISE NOTICE 'BB-06 PASS: Checksum SHA-256 y scope validados.';

    -- Documento pending (no debe aparecer en app_search_chunks)
    INSERT INTO documents (name, original_filename, mime_type, file_size_bytes, checksum_sha256, status, uploaded_by)
    VALUES ('Doc Pending', 'pend.pdf', 'application/pdf', 100, repeat('e', 64), 'pending', v_admin_id)
    RETURNING id INTO v_doc_pending;

    INSERT INTO document_chunks (document_id, chunk_index, content, embedding) VALUES
        (v_doc_perm, 0, 'Chunk permanente', v_zero_vec),
        (v_doc_pending, 0, 'Chunk pending', v_zero_vec),
        (v_doc_temp_a, 0, 'Chunk temp A', v_zero_vec);

    -- BB-07: Audit log append-only (UPDATE y DELETE bloqueados por trigger)
    INSERT INTO audit_logs (admin_id, action, target_type, entry_hash)
    VALUES (v_admin_id, 'QA_EVENT', 'system', repeat('0', 64));

    BEGIN
        UPDATE audit_logs SET action = 'TAMPERED' WHERE action = 'QA_EVENT';
        RAISE EXCEPTION 'BB-07 FALLÓ: se permitió UPDATE en audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        DELETE FROM audit_logs WHERE action = 'QA_EVENT';
        RAISE EXCEPTION 'BB-07 FALLÓ: se permitió DELETE en audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RAISE NOTICE 'BB-07 PASS: Trigger de inmutabilidad en audit_logs verificado.';

    -- BB-08 y BB-09: app_search_chunks (solo ready, filtro IDs, array vacío, límites 1..30)
    SELECT COUNT(*) INTO v_count FROM app_search_chunks(v_zero_vec, NULL, NULL);
    IF v_count <> 2 THEN
        RAISE EXCEPTION 'BB-08 FALLÓ: se esperaban 2 chunks ready, obtenidos %', v_count;
    END IF;
    SELECT COUNT(*) INTO v_count FROM app_search_chunks(v_zero_vec, ARRAY[]::UUID[], 8);
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'BB-08 FALLÓ: array vacío debería devolver 0 filas, obtuvo %', v_count;
    END IF;
    SELECT COUNT(*) INTO v_count FROM app_search_chunks(v_zero_vec, ARRAY[v_doc_perm], 1);
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'BB-09 FALLÓ: límite 1 debería devolver 1 fila, obtuvo %', v_count;
    END IF;
    RAISE NOTICE 'BB-08/BB-09 PASS: app_search_chunks filtra ready, IDs y límites correctamente.';

    -- BB-10, BB-11, BB-12, BB-13: RLS y privilegios con rol app_runtime
    EXECUTE 'SET LOCAL ROLE app_runtime';

    -- Anónimo (sin contexto ni espacios en blanco)
    PERFORM set_config('app.current_role', '', true);
    PERFORM set_config('app.current_user_id', '   ', true);
    SELECT COUNT(*) INTO v_count FROM users;
    IF v_count <> 0 THEN RAISE EXCEPTION 'BB-10 FALLÓ: anónimo leyó users'; END IF;
    SELECT COUNT(*) INTO v_count FROM documents;
    IF v_count <> 0 THEN RAISE EXCEPTION 'BB-11 FALLÓ: anónimo leyó documents'; END IF;
    SELECT COUNT(*) INTO v_count FROM document_chunks;
    IF v_count <> 0 THEN RAISE EXCEPTION 'BB-12 FALLÓ: anónimo leyó document_chunks'; END IF;

    BEGIN
        INSERT INTO audit_logs (action, target_type) VALUES ('ANON_SPAM', 'system');
        RAISE EXCEPTION 'BB-13 FALLÓ: anónimo pudo insertar en audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- Usuario A: ve sus registros, permanentes y su temp; NO ve B
    PERFORM set_config('app.current_role', 'user', true);
    PERFORM set_config('app.current_user_id', v_user_a::text, true);
    SELECT COUNT(*) INTO v_count FROM users;
    IF v_count <> 1 THEN RAISE EXCEPTION 'BB-10 FALLÓ: usuario A vio % usuarios', v_count; END IF;
    SELECT COUNT(*) INTO v_count FROM conversations;
    IF v_count <> 1 THEN RAISE EXCEPTION 'BB-10 FALLÓ: usuario A vio % conversaciones', v_count; END IF;
    SELECT COUNT(*) INTO v_count FROM document_chunks;
    IF v_count <> 3 THEN RAISE EXCEPTION 'BB-12 FALLÓ: usuario A vio % chunks', v_count; END IF;

    -- Usuario B: NO ve documento temporal ni chunks de A
    PERFORM set_config('app.current_user_id', v_user_b::text, true);
    SELECT COUNT(*) INTO v_count FROM documents WHERE id = v_doc_temp_a;
    IF v_count <> 0 THEN RAISE EXCEPTION 'BB-11 FALLÓ: usuario B vio doc temporal de A'; END IF;
    SELECT COUNT(*) INTO v_count FROM document_chunks WHERE document_id = v_doc_temp_a;
    IF v_count <> 0 THEN RAISE EXCEPTION 'BB-12 FALLÓ: usuario B vio chunk temporal de A'; END IF;

    -- BB-13: app_runtime sin UPDATE/DELETE/TRUNCATE en audit_logs
    PERFORM set_config('app.current_role', 'admin', true);
    BEGIN
        UPDATE audit_logs SET action = 'X';
        RAISE EXCEPTION 'BB-13 FALLÓ: app_runtime pudo UPDATE audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        DELETE FROM audit_logs;
        RAISE EXCEPTION 'BB-13 FALLÓ: app_runtime pudo DELETE audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        TRUNCATE audit_logs;
        RAISE EXCEPTION 'BB-13 FALLÓ: app_runtime pudo TRUNCATE audit_logs';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    RAISE NOTICE 'BB-10/BB-11/BB-12/BB-13 PASS: RLS y privilegios de app_runtime verificados.';
END $$;

ROLLBACK;
