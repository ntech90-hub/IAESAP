import crypto from 'crypto';
import type { Request } from 'express';

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata.goog',
  '100.100.100.200',
]);

/**
 * Generates or validates a correlation ID for tracing requests across logs and audit entries.
 */
export function resolveRequestId(req: Request): string {
  const incoming = req.headers['x-request-id'];
  if (typeof incoming === 'string' && SAFE_REQUEST_ID_RE.test(incoming.trim())) {
    return incoming.trim();
  }
  return crypto.randomUUID();
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Validates outbound service URLs (scheme allowlist + blocks cloud metadata / link-local endpoints).
 */
export function validateOutboundUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('La URL del servicio externo no es válida.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten conexiones HTTP o HTTPS hacia servicios externos.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_METADATA_HOSTS.has(host) || host.startsWith('169.254.') || host.startsWith('fe80:')) {
    throw new Error('Destino de red no permitido por política de seguridad.');
  }

  return parsed;
}

/**
 * Validates uploaded file content against dangerous executable headers and expected format signatures.
 */
export function validateFileSignature(
  buffer: Buffer,
  ext: string,
): { ok: boolean; reason?: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, reason: 'El archivo está vacío.' };
  }

  const normalizedExt = ext.toLowerCase();

  // Block executable binaries regardless of extension (PE/MZ, ELF, Mach-O, shell scripts)
  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return { ok: false, reason: 'Se rechazó el archivo por contener una firma de ejecutable.' };
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    return { ok: false, reason: 'Se rechazó el archivo por contener una firma de ejecutable.' };
  }
  if (
    buffer.length >= 4 &&
    ((buffer[0] === 0xfe && buffer[1] === 0xed && buffer[2] === 0xfa && (buffer[3] === 0xce || buffer[3] === 0xcf)) ||
      (buffer[0] === 0xca && buffer[1] === 0xfe && buffer[2] === 0xba && buffer[3] === 0xbe))
  ) {
    return { ok: false, reason: 'Se rechazó el archivo por contener una firma de ejecutable.' };
  }
  if (buffer.length >= 2 && buffer[0] === 0x23 && buffer[1] === 0x21) {
    return { ok: false, reason: 'No se permiten scripts ejecutables.' };
  }

  // Verify magic bytes for common binary formats
  if (normalizedExt === '.pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { ok: false, reason: 'El contenido del archivo no corresponde a un PDF válido.' };
    }
  } else if (['.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp', '.epub'].includes(normalizedExt)) {
    const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isZip) {
      return { ok: false, reason: `El contenido no corresponde a un archivo ${normalizedExt.toUpperCase()} válido.` };
    }
  } else if (['.doc', '.xls', '.ppt'].includes(normalizedExt)) {
    const isOle =
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;
    const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isOle && !isZip) {
      return { ok: false, reason: `El contenido no corresponde a un documento Office válido (${normalizedExt.toUpperCase()}).` };
    }
  } else if (normalizedExt === '.png') {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (!isPng) {
      return { ok: false, reason: 'El contenido no corresponde a una imagen PNG válida.' };
    }
  } else if (normalizedExt === '.jpg' || normalizedExt === '.jpeg') {
    const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!isJpeg) {
      return { ok: false, reason: 'El contenido no corresponde a una imagen JPEG válida.' };
    }
  } else if (normalizedExt === '.gif') {
    const header = buffer.subarray(0, 6).toString('ascii');
    if (header !== 'GIF87a' && header !== 'GIF89a') {
      return { ok: false, reason: 'El contenido no corresponde a una imagen GIF válida.' };
    }
  } else if (normalizedExt === '.webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (riff !== 'RIFF' || webp !== 'WEBP') {
      return { ok: false, reason: 'El contenido no corresponde a una imagen WEBP válida.' };
    }
  }

  return { ok: true };
}

/**
 * Flags administrative activity occurring outside standard Colombian business hours (06:00–22:00 COT / UTC-5).
 */
export function isOutsideBusinessHoursCot(isoTimestamp: string): boolean {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return false;
  const cotHour = (date.getUTCHours() + 24 - 5) % 24;
  return cotHour < 6 || cotHour >= 22;
}

/**
 * Computes a tamper-evident SHA-256 hash linking an audit record to the previous record's hash.
 */
export function computeAuditEntryHash(
  entry: {
    id: string;
    adminId: string | null;
    adminEmail: string | null;
    action: string;
    targetType: string;
    targetId: string | null;
    metadata: Record<string, unknown>;
    ipAddress: string | null;
    requestId?: string | null;
    createdAt: string;
  },
  prevHash: string,
): string {
  const canonical = JSON.stringify({
    prevHash,
    id: entry.id,
    adminId: entry.adminId,
    adminEmail: entry.adminEmail,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    metadata: entry.metadata,
    ipAddress: entry.ipAddress,
    requestId: entry.requestId ?? null,
    createdAt: entry.createdAt,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Constant-time comparison of two hex SHA-256 digests.
 */
export function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a.trim().toLowerCase(), 'hex');
    const bufB = Buffer.from(b.trim().toLowerCase(), 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}
