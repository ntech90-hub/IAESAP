import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config.ts';

export interface SessionPayload {
  sub: string;
  kind: 'user' | 'admin';
  role?: 'superadmin' | 'admin';
  email?: string;
  name: string;
  jti?: string;
  exp: number;
}

const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(): void {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp < nowSec) revokedTokens.delete(jti);
  }
}

export function revokeToken(token: string | null | undefined): void {
  if (!token) return;
  const payload = verifyToken(token);
  if (!payload?.jti || !payload.exp) return;
  pruneRevokedTokens();
  revokedTokens.set(payload.jti, payload.exp);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

export function signToken(
  payload: Omit<SessionPayload, 'exp' | 'jti'>,
  ttlSeconds = config.sessionTtl.userSec,
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const fullPayload: SessionPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', config.sessionSecret).update(`${header}.${body}`).digest(),
  );
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const parsedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== 'HS256') return null;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', config.sessionSecret).update(`${header}.${body}`).digest(),
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body)) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (payload.jti) {
      pruneRevokedTokens();
      if (revokedTokens.has(payload.jti)) return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractToken(req: Request, cookieName: string): { token: string | null; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), fromCookie: false };
  }
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return { token: null, fromCookie: false };
  for (const pair of cookieHeader.split(';')) {
    const [k, ...rest] = pair.trim().split('=');
    if (k === cookieName) return { token: decodeURIComponent(rest.join('=')), fromCookie: true };
  }
  return { token: null, fromCookie: false };
}

function isHttpsRequest(req?: Request): boolean {
  if (config.isProd) return true;
  if (!req) return false;
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return false;
}

function buildCookieHeader(
  name: string,
  value: string,
  maxAgeMs: number,
  https: boolean,
): string {
  const maxAgeSec = Math.max(0, Math.floor(maxAgeMs / 1000));
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

export function setSessionCookie(
  res: Response,
  name: string,
  token: string,
  maxAgeMs: number,
  req?: Request,
): void {
  const https = isHttpsRequest(req);
  appendSetCookie(res, buildCookieHeader(name, token, maxAgeMs, https));
}

export function clearSessionCookie(res: Response, name: string, req?: Request): void {
  const https = isHttpsRequest(req);
  appendSetCookie(res, buildCookieHeader(name, '', 0, https));
}

function verifyCookieOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  // Custom header added by SPA API client signals same-origin script invocation.
  if (req.headers['x-requested-with'] === 'fetch') return true;

  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== 'string') return false;

  try {
    const originHost = new URL(originHeader).host;
    const forwardedHost = req.headers['x-forwarded-host'];
    const expectedHost =
      (typeof forwardedHost === 'string' && forwardedHost.split(',')[0].trim()) ||
      req.headers.host ||
      '';
    return Boolean(expectedHost) && originHost === expectedHost;
  } catch {
    return false;
  }
}

export interface AuthedRequest extends Request {
  session?: SessionPayload;
}

export function requireUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, fromCookie } = extractToken(req, 'cd_user_session');
  if (fromCookie && !verifyCookieOrigin(req)) {
    res.status(403).json({ error: 'Solicitud rechazada por verificación de origen.' });
    return;
  }
  const payload = token ? verifyToken(token) : null;
  if (!payload || payload.kind !== 'user') {
    res.status(401).json({ error: 'Debes registrarte o iniciar sesión antes de continuar.' });
    return;
  }
  req.session = payload;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, fromCookie } = extractToken(req, 'cd_admin_session');
  if (fromCookie && !verifyCookieOrigin(req)) {
    res.status(403).json({ error: 'Solicitud rechazada por verificación de origen.' });
    return;
  }
  const payload = token ? verifyToken(token) : null;
  if (!payload || payload.kind !== 'admin') {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión como administrador.' });
    return;
  }
  req.session = payload;
  next();
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? '127.0.0.1';
}
