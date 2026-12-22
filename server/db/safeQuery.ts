import { z } from 'zod';

/**
 * Minimal compatible interface for pg.PoolClient / pg.Pool or any parameterized SQL driver.
 */
export interface ParameterizedClient {
  query<T = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}

export interface RlsSessionContext {
  userId?: string | null;
  role: 'user' | 'admin' | 'superadmin' | 'auth_lookup';
}

const SQL_COMMENT_RE = /--|\/\*|\*\//;
const FORBIDDEN_DDL_RE = /\b(DROP|TRUNCATE|ALTER|GRANT|REVOKE|CREATE\s+ROLE|COPY\s+.+\s+FROM|PG_READ_FILE|PG_SLEEP)\b/i;
const SAFE_IDENTIFIER_RE = /^[a-z_][a-z0-9_]{0,62}$/;
const UUID_SCHEMA = z.string().uuid();

/**
 * Validates that a SQL statement uses safe parameterized placeholders ($1, $2, ...)
 * without stacked statements, SQL comments, or DDL keywords.
 */
export function assertSafeParameterizedSql(
  sql: string,
  params: readonly unknown[],
): void {
  const trimmed = sql.trim();
  if (!trimmed) {
    throw new Error('La consulta SQL no puede estar vacía.');
  }
  if (SQL_COMMENT_RE.test(trimmed)) {
    throw new Error('Consulta rechazada: no se permiten comentarios SQL.');
  }
  // Reject stacked statements (any semicolon except an optional trailing one).
  const withoutTrailingSemi = trimmed.replace(/;\s*$/, '');
  if (withoutTrailingSemi.includes(';')) {
    throw new Error('Consulta rechazada: no se permiten múltiples sentencias SQL encadenadas.');
  }
  if (FORBIDDEN_DDL_RE.test(withoutTrailingSemi)) {
    throw new Error('Consulta rechazada: operación DDL o peligrosa no permitida en tiempo de ejecución.');
  }
  // Ensure every referenced $N placeholder is backed by a provided parameter.
  const placeholders = [...withoutTrailingSemi.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
  for (const idx of placeholders) {
    if (!Number.isInteger(idx) || idx < 1 || idx > params.length) {
      throw new Error(`Consulta rechazada: parámetro $${idx} fuera de rango.`);
    }
  }
  if (params.some((p) => p === undefined)) {
    throw new Error('Consulta rechazada: los parámetros SQL no pueden ser undefined (usa null).');
  }
}

/**
 * Executes a strictly parameterized query with safety assertions.
 */
export async function safeQuery<T = Record<string, unknown>>(
  client: ParameterizedClient,
  sql: string,
  params: readonly unknown[] = [],
): Promise<{ rows: T[]; rowCount: number | null }> {
  assertSafeParameterizedSql(sql, params);
  return client.query<T>(sql, [...params]);
}

/**
 * Ensures dynamic identifiers (if ever needed) match an explicit allowlist.
 */
export function assertAllowedColumn<T extends string>(
  column: string,
  allowlist: readonly T[],
): T {
  if (!SAFE_IDENTIFIER_RE.test(column) || !allowlist.includes(column as T)) {
    throw new Error(`Columna no permitida: ${column}`);
  }
  return column as T;
}

export function assertSortDirection(dir: string): 'ASC' | 'DESC' {
  const upper = dir.trim().toUpperCase();
  if (upper !== 'ASC' && upper !== 'DESC') {
    throw new Error('Dirección de ordenamiento no válida.');
  }
  return upper;
}

/**
 * Runs a callback inside a transaction with PostgreSQL Row Level Security context
 * set via bound parameters (never string interpolation).
 */
export async function withRlsContext<T>(
  client: ParameterizedClient,
  context: RlsSessionContext,
  work: (tx: ParameterizedClient) => Promise<T>,
): Promise<T> {
  const userId = context.userId ? UUID_SCHEMA.parse(context.userId) : '';
  const role = z.enum(['user', 'admin', 'superadmin', 'auth_lookup']).parse(context.role);

  await safeQuery(client, 'BEGIN');
  try {
    await safeQuery(client, `SELECT set_config('app.current_user_id', $1, true)`, [userId]);
    await safeQuery(client, `SELECT set_config('app.current_role', $1, true)`, [role]);
    const result = await work(client);
    await safeQuery(client, 'COMMIT');
    return result;
  } catch (err) {
    await safeQuery(client, 'ROLLBACK').catch(() => {});
    throw err;
  }
}

const STRICT_EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const STRICT_PHONE_RE = /^\+?[0-9\s()-]{10,20}$/;

/**
 * Parameterized repository queries ready for PostgreSQL 16 + pgvector deployments.
 * Zero string concatenation of untrusted values anywhere.
 */
export const parameterizedRepo = {
  async findUserByLoginCredentials(
    client: ParameterizedClient,
    email: string,
    phoneRaw: string,
    documentNumber: string,
  ) {
    const normalizedEmail = email.trim().toLowerCase();
    if (
      normalizedEmail.length > 180 ||
      normalizedEmail.includes('..') ||
      !STRICT_EMAIL_RE.test(normalizedEmail)
    ) {
      throw new Error('Formato de correo electrónico inválido.');
    }
    const localPart = normalizedEmail.split('@')[0] ?? '';
    if (localPart.startsWith('.') || localPart.endsWith('.')) {
      throw new Error('Formato de correo electrónico inválido.');
    }

    const trimmedPhone = phoneRaw.trim();
    if (!STRICT_PHONE_RE.test(trimmedPhone)) {
      throw new Error('Formato de teléfono inválido.');
    }
    const normalizedPhone = z.string().regex(/^\d{10,15}$/).parse(trimmedPhone.replace(/\D/g, ''));
    const normalizedDoc = z
      .string()
      .min(5)
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/)
      .parse(documentNumber.trim().toUpperCase());

    return withRlsContext(client, { role: 'auth_lookup' }, (tx) =>
      safeQuery(
        tx,
        `SELECT id, full_name, document_type, document_number, email, phone, entity, position, workspace_id, consent_accepted_at, consent_version, created_at, updated_at
         FROM users
         WHERE LOWER(email) = $1
           AND REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $2
           AND UPPER(document_number) = $3
         LIMIT 1`,
        [normalizedEmail, normalizedPhone, normalizedDoc],
      ),
    );
  },

  async listConversationsByUser(
    client: ParameterizedClient,
    userId: string,
    sortBy: 'created_at' | 'updated_at' = 'updated_at',
    sortDir: 'ASC' | 'DESC' = 'DESC',
  ) {
    const validUserId = UUID_SCHEMA.parse(userId);
    const safeColumn = assertAllowedColumn(sortBy, ['created_at', 'updated_at'] as const);
    const safeDir = assertSortDirection(sortDir);

    return withRlsContext(client, { userId: validUserId, role: 'user' }, (tx) =>
      safeQuery(
        tx,
        `SELECT id, user_id, title, created_at, updated_at
         FROM conversations
         WHERE user_id = $1
         ORDER BY ${safeColumn} ${safeDir}
         LIMIT 100`,
        [validUserId],
      ),
    );
  },

  async insertAuditLog(
    client: ParameterizedClient,
    context: RlsSessionContext,
    entry: {
      adminId: string | null;
      adminEmail: string | null;
      action: string;
      targetType: string;
      targetId: string | null;
      metadata: Record<string, unknown>;
      ipAddress: string | null;
      requestId: string | null;
      afterHours: boolean;
      prevHash: string;
      entryHash: string;
    },
  ) {
    const safeAdminId = entry.adminId ? UUID_SCHEMA.parse(entry.adminId) : null;
    const safeTargetId = entry.targetId ? UUID_SCHEMA.parse(entry.targetId) : null;
    const safeHash = z.string().regex(/^[0-9a-f]{64}$/).parse(entry.entryHash);

    return withRlsContext(client, context, (tx) =>
      safeQuery(
        tx,
        `INSERT INTO audit_logs
         (admin_id, admin_email, action, target_type, target_id, metadata, ip_address, request_id, after_hours, prev_hash, entry_hash)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::inet, $8, $9, $10, $11)
         RETURNING id, created_at`,
        [
          safeAdminId,
          entry.adminEmail,
          entry.action.slice(0, 80),
          entry.targetType.slice(0, 50),
          safeTargetId,
          JSON.stringify(entry.metadata ?? {}),
          entry.ipAddress,
          entry.requestId,
          Boolean(entry.afterHours),
          entry.prevHash,
          safeHash,
        ],
      ),
    );
  },
};
