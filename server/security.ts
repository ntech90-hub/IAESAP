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

const STORE_ENVELOPE_PREFIX = 'enc:v1:';
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAFE_RESOURCE_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

/**
 * Encrypts a JSON string for storage at rest using AES-256-GCM and scrypt key derivation.
 */
export function encryptStorePayload(plainText: string, secret: string): string {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    STORE_ENVELOPE_PREFIX.slice(0, -1),
    salt.toString('base64'),
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

export function isEncryptedStorePayload(raw: string): boolean {
  return raw.startsWith(STORE_ENVELOPE_PREFIX);
}

/**
 * Decrypts an AES-256-GCM store envelope created by encryptStorePayload.
 */
export function decryptStorePayload(envelope: string, secret: string): string {
  const parts = envelope.slice(STORE_ENVELOPE_PREFIX.length).split(':');
  if (parts.length !== 4) {
    throw new Error('Formato cifrado de almacenamiento inválido.');
  }
  const [saltB64, ivB64, tagB64, dataB64] = parts;
  const salt = Buffer.from(saltB64, 'base64');
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const encrypted = Buffer.from(dataB64, 'base64');
  const key = crypto.scryptSync(secret, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

/**
 * Recursively detects prototype-pollution keys (__proto__, constructor, prototype).
 */
export function hasDangerousObjectKeys(value: unknown, depth = 0): boolean {
  if (depth > 20 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousObjectKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (hasDangerousObjectKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Validates route :id parameters against strict alphanumeric/UUID-safe pattern.
 */
export function isSafeResourceId(id: string | undefined): boolean {
  return typeof id === 'string' && SAFE_RESOURCE_ID_RE.test(id);
}

/**
 * In-memory per-account brute-force lockout tracker (complements IP rate limiting).
 */
export class AccountLockoutTracker {
  private attempts = new Map<string, { count: number; firstAttemptAt: number; lockedUntil: number }>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly windowMs = 15 * 60 * 1000,
    private readonly lockoutMs = 15 * 60 * 1000,
  ) {}

  private normalize(key: string): string {
    return key.trim().toLowerCase().slice(0, 200);
  }

  getRemainingLockSeconds(key: string): number {
    const entry = this.attempts.get(this.normalize(key));
    if (!entry) return 0;
    const now = Date.now();
    if (entry.lockedUntil > now) {
      return Math.ceil((entry.lockedUntil - now) / 1000);
    }
    if (now - entry.firstAttemptAt > this.windowMs) {
      this.attempts.delete(this.normalize(key));
    }
    return 0;
  }

  recordFailure(key: string): { locked: boolean; retryAfterSec: number } {
    const norm = this.normalize(key);
    const now = Date.now();
    const existing = this.attempts.get(norm);
    if (!existing || now - existing.firstAttemptAt > this.windowMs) {
      this.attempts.set(norm, { count: 1, firstAttemptAt: now, lockedUntil: 0 });
      return { locked: false, retryAfterSec: 0 };
    }
    existing.count += 1;
    if (existing.count >= this.maxAttempts) {
      existing.lockedUntil = now + this.lockoutMs;
      return { locked: true, retryAfterSec: Math.ceil(this.lockoutMs / 1000) };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.attempts.delete(this.normalize(key));
  }
}
