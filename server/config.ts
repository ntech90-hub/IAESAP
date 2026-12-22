import 'dotenv/config';
import crypto from 'crypto';

function toInt(val: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(val ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function toFloat(val: string | undefined, fallback: number): number {
  const parsed = Number.parseFloat(val ?? '');
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  port: toInt(process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  corsOrigin: process.env.CORS_ORIGIN ?? '',
  sessionSecret:
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
      ? process.env.SESSION_SECRET
      : crypto.randomBytes(32).toString('hex'),
  sessionTtl: {
    userSec: toInt(process.env.USER_SESSION_TTL_SEC, 60 * 60 * 24 * 30),
    adminSec: toInt(process.env.ADMIN_SESSION_TTL_SEC, 60 * 60 * 8),
  },
  anythingLLM: {
    baseUrl: (process.env.ANYTHINGLLM_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    apiKey: process.env.ANYTHINGLLM_API_KEY ?? '',
    chatModel: process.env.ANYTHINGLLM_CHAT_MODEL ?? 'default',
    embedModel: process.env.ANYTHINGLLM_EMBED_MODEL ?? 'default',
    embedDimensions: toInt(process.env.ANYTHINGLLM_EMBED_DIMENSIONS, 1024),
    numCtx: toInt(process.env.ANYTHINGLLM_NUM_CTX, 8192),
    temperature: Math.min(1, Math.max(0, toFloat(process.env.ANYTHINGLLM_TEMPERATURE, 0.15))),
    timeoutMs: toInt(process.env.ANYTHINGLLM_TIMEOUT_MS, 120000),
  },
  ollama: {
    baseUrl: (process.env.OLLAMA_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    chatModel: process.env.OLLAMA_CHAT_MODEL ?? 'gemma4:12b',
    embedModel: process.env.OLLAMA_EMBED_MODEL ?? 'bge-m3',
    embedDimensions: toInt(process.env.OLLAMA_EMBED_DIMENSIONS, 1024),
    numCtx: toInt(process.env.OLLAMA_NUM_CTX, 8192),
    numParallel: toInt(process.env.OLLAMA_NUM_PARALLEL, 2),
    temperature: Math.min(1, Math.max(0, toFloat(process.env.OLLAMA_TEMPERATURE, 0.15))),
    keepAlive: process.env.OLLAMA_KEEP_ALIVE ?? '30m',
    timeoutMs: toInt(process.env.OLLAMA_TIMEOUT_MS, 120000),
  },
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  adminSeed: {
    email: (process.env.ADMIN_SEED_EMAIL ?? 'admin@entidad.gov.co').trim().toLowerCase(),
    fullName: (process.env.ADMIN_SEED_FULL_NAME ?? 'Administrador del Sistema').trim(),
    password: (process.env.ADMIN_SEED_PASSWORD ?? '').trim(),
  },
  dataFile: process.env.DATA_STORE_PATH ?? 'data/store.json',
  dataEncryptionKey: (process.env.DATA_ENCRYPTION_KEY ?? '').trim(),
  uploadMaxBytes: 20 * 1024 * 1024, // 20 MB
  consentVersion: 'v1.0',
};
