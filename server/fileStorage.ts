import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { DocumentSourceKind } from './types.ts';

export const UPLOAD_ROOT = path.resolve(process.cwd(), 'data', 'uploads');

export const EXTENSION_MIME_MAP: Record<string, string> = {
  // Documentos
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.rtf': 'application/rtf',
  '.odt': 'application/vnd.oasis.opendocument.text',
  // Hojas de cálculo
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.csv': 'text/csv',
  // Presentaciones
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.odp': 'application/vnd.oasis.opendocument.presentation',
  // Texto y datos estructurados
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.epub': 'application/epub+zip',
};

export const IMAGE_EXTENSION_MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export const ALLOWED_PERMANENT_EXTENSIONS = new Set(Object.keys(EXTENSION_MIME_MAP));
export const ALLOWED_TEMPORARY_EXTENSIONS = new Set([
  ...Object.keys(EXTENSION_MIME_MAP),
  ...Object.keys(IMAGE_EXTENSION_MIME_MAP),
]);

export function getNormalizedExtension(filename: string): string {
  return path.extname(filename).toLowerCase();
}

export function isAllowedPermanentExtension(ext: string): boolean {
  return ALLOWED_PERMANENT_EXTENSIONS.has(ext.toLowerCase());
}

export function isAllowedTemporaryExtension(ext: string): boolean {
  return ALLOWED_TEMPORARY_EXTENSIONS.has(ext.toLowerCase());
}

export function resolveMimeType(filename: string, providedMime?: string): string {
  const ext = getNormalizedExtension(filename);
  if (EXTENSION_MIME_MAP[ext]) return EXTENSION_MIME_MAP[ext];
  if (IMAGE_EXTENSION_MIME_MAP[ext]) return IMAGE_EXTENSION_MIME_MAP[ext];
  if (providedMime && providedMime !== 'application/octet-stream') return providedMime;
  return 'application/octet-stream';
}

export function isImageExtension(filename: string): boolean {
  return getNormalizedExtension(filename) in IMAGE_EXTENSION_MIME_MAP;
}

export function detectSourceKind(filename: string): DocumentSourceKind {
  const ext = getNormalizedExtension(filename);
  switch (ext) {
    case '.pdf':
      return 'pdf';
    case '.docx':
      return 'docx';
    case '.doc':
      return 'doc';
    case '.xlsx':
      return 'xlsx';
    case '.xls':
      return 'xls';
    case '.pptx':
      return 'pptx';
    case '.ppt':
      return 'ppt';
    case '.csv':
      return 'csv';
    case '.md':
      return 'md';
    case '.txt':
      return 'txt';
    case '.html':
    case '.htm':
      return 'html';
    case '.json':
      return 'json';
    case '.xml':
      return 'xml';
    case '.rtf':
      return 'rtf';
    case '.odt':
      return 'odt';
    case '.ods':
      return 'ods';
    case '.odp':
      return 'odp';
    case '.epub':
      return 'epub';
    case '.png':
    case '.jpg':
    case '.jpeg':
    case '.webp':
    case '.gif':
      return 'image';
    default:
      return 'txt';
  }
}

export function supportsLocalTextExtraction(filename: string): boolean {
  const ext = getNormalizedExtension(filename);
  return new Set([
    '.pdf',
    '.docx',
    '.xlsx',
    '.xls',
    '.ods',
    '.md',
    '.txt',
    '.csv',
    '.html',
    '.htm',
    '.json',
    '.xml',
  ]).has(ext);
}

function ensureUploadDir(scope: 'permanent' | 'temporary'): string {
  const dir = path.join(UPLOAD_ROOT, scope);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

function resolveSafePath(relativePath: string): string | null {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(UPLOAD_ROOT, normalized);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * Guarda el archivo original en disco usando un nombre UUID seguro (sin path traversal).
 * Devuelve la ruta relativa respecto a UPLOAD_ROOT para almacenarla internamente.
 */
export function saveUploadedFile(
  buffer: Buffer,
  originalFilename: string,
  scope: 'permanent' | 'temporary',
): string {
  const ext = getNormalizedExtension(originalFilename);
  const safeExt =
    scope === 'temporary'
      ? ALLOWED_TEMPORARY_EXTENSIONS.has(ext)
        ? ext
        : '.bin'
      : ALLOWED_PERMANENT_EXTENSIONS.has(ext)
        ? ext
        : '.bin';
  const dir = ensureUploadDir(scope);
  const fileName = `${crypto.randomUUID()}${safeExt}`;
  const fullPath = path.join(dir, fileName);
  fs.writeFileSync(fullPath, buffer, { mode: 0o600 });
  return `${scope}/${fileName}`;
}

export function readStoredFile(relativePath?: string | null): Buffer | null {
  if (!relativePath) return null;
  const fullPath = resolveSafePath(relativePath);
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  try {
    return fs.readFileSync(fullPath);
  } catch {
    return null;
  }
}

export function deleteStoredFile(relativePath?: string | null): void {
  if (!relativePath) return;
  const fullPath = resolveSafePath(relativePath);
  if (!fullPath || !fs.existsSync(fullPath)) return;
  try {
    fs.unlinkSync(fullPath);
  } catch (err) {
    console.warn('[fileStorage] No se pudo eliminar el archivo local:', err);
  }
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name).replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').trim();
  return base || 'documento';
}
