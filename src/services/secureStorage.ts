/**
 * Encrypted browser storage wrapper using Web Crypto API (AES-256-GCM).
 *
 * - Generates a per-browser, non-extractable AES-256-GCM CryptoKey stored in IndexedDB.
 * - Uses a fresh random 96-bit IV for every stored entry (`enc:v1:<iv>:<ciphertext>`).
 * - Automatically detects tampering (authentication tag failure) and discards invalid entries.
 * - NOTE: Sensitive credentials (session tokens, passwords, PII) must NEVER be stored in
 *   localStorage or sessionStorage; they belong in HttpOnly cookies and server-side storage.
 */

const ENVELOPE_PREFIX = 'enc:v1:';
const KEY_DB_NAME = 'esap_secure_keystore';
const KEY_STORE_NAME = 'keys';
const KEY_ID = 'storage-aes-gcm-v1';

let cachedKeyPromise: Promise<CryptoKey | null> | null = null;
const memoryFallback = new Map<string, string>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE_NAME)) {
        db.createObjectStore(KEY_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir IndexedDB.'));
  });
}

function readStoredKey(db: IDBDatabase): Promise<CryptoKey | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE_NAME, 'readonly');
    const req = tx.objectStore(KEY_STORE_NAME).get(KEY_ID);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error ?? new Error('Error leyendo llave local.'));
  });
}

function writeStoredKey(db: IDBDatabase, key: CryptoKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEY_STORE_NAME, 'readwrite');
    const req = tx.objectStore(KEY_STORE_NAME).put(key, KEY_ID);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Error guardando llave local.'));
  });
}

async function getOrCreateKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle || typeof indexedDB === 'undefined') {
    return null;
  }
  if (!cachedKeyPromise) {
    cachedKeyPromise = (async () => {
      try {
        const db = await openKeyDb();
        const existing = await readStoredKey(db);
        if (existing) {
          db.close();
          return existing;
        }
        // Non-extractable key: JS code can encrypt/decrypt but cannot export the raw key bytes.
        const created = await crypto.subtle.generateKey(
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt'],
        );
        await writeStoredKey(db, created);
        db.close();
        return created;
      } catch {
        return null;
      }
    })();
  }
  return cachedKeyPromise;
}

async function encryptValue(plainText: string): Promise<string | null> {
  const key = await getOrCreateKey();
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plainText);
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `${ENVELOPE_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuffer))}`;
}

async function decryptValue(envelope: string): Promise<string | null> {
  if (!envelope.startsWith(ENVELOPE_PREFIX)) return null;
  const parts = envelope.slice(ENVELOPE_PREFIX.length).split(':');
  if (parts.length !== 2) return null;
  const key = await getOrCreateKey();
  if (!key) return null;
  try {
    const iv = base64ToBytes(parts[0]);
    const cipherBytes = base64ToBytes(parts[1]);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource,
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    // Authentication tag failed or key changed -> discard tampered/stale value.
    return null;
  }
}

function getBackingStorage(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function createEncryptedStorage(kind: 'local' | 'session') {
  const memPrefix = `${kind}:`;
  return {
    async setItem(storageKey: string, value: string): Promise<void> {
      memoryFallback.set(memPrefix + storageKey, value);
      const storage = getBackingStorage(kind);
      if (!storage) return;
      try {
        const encrypted = await encryptValue(value);
        if (encrypted) {
          storage.setItem(storageKey, encrypted);
        } else {
          // Do not fall back to plaintext storage when Web Crypto is unavailable.
          storage.removeItem(storageKey);
        }
      } catch {
        // ignore quota/private-mode errors
      }
    },

    async getItem(storageKey: string): Promise<string | null> {
      const storage = getBackingStorage(kind);
      if (!storage) return memoryFallback.get(memPrefix + storageKey) ?? null;
      let raw: string | null = null;
      try {
        raw = storage.getItem(storageKey);
      } catch {
        return memoryFallback.get(memPrefix + storageKey) ?? null;
      }
      if (!raw) {
        return memoryFallback.get(memPrefix + storageKey) ?? null;
      }

      if (raw.startsWith(ENVELOPE_PREFIX)) {
        const decrypted = await decryptValue(raw);
        if (decrypted === null) {
          try {
            storage.removeItem(storageKey);
          } catch {
            // ignore
          }
          memoryFallback.delete(memPrefix + storageKey);
          return null;
        }
        memoryFallback.set(memPrefix + storageKey, decrypted);
        return decrypted;
      }

      // Migrate legacy plaintext value to AES-256-GCM envelope automatically.
      const encrypted = await encryptValue(raw);
      try {
        if (encrypted) {
          storage.setItem(storageKey, encrypted);
        } else {
          storage.removeItem(storageKey);
        }
      } catch {
        // ignore
      }
      memoryFallback.set(memPrefix + storageKey, raw);
      return raw;
    },

    async setJson<T>(storageKey: string, value: T): Promise<void> {
      await this.setItem(storageKey, JSON.stringify(value));
    },

    async getJson<T>(storageKey: string): Promise<T | null> {
      const raw = await this.getItem(storageKey);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        this.removeItem(storageKey);
        return null;
      }
    },

    removeItem(storageKey: string): void {
      memoryFallback.delete(memPrefix + storageKey);
      const storage = getBackingStorage(kind);
      if (!storage) return;
      try {
        storage.removeItem(storageKey);
      } catch {
        // ignore
      }
    },

    clear(): void {
      for (const k of Array.from(memoryFallback.keys())) {
        if (k.startsWith(memPrefix)) memoryFallback.delete(k);
      }
      const storage = getBackingStorage(kind);
      if (!storage) return;
      try {
        storage.clear();
      } catch {
        // ignore
      }
    },

    /** Removes any plaintext (non-encrypted) entries matching the provided keys. */
    purgePlaintextKeys(keys: string[]): void {
      const storage = getBackingStorage(kind);
      if (!storage) return;
      for (const k of keys) {
        try {
          storage.removeItem(k);
        } catch {
          // ignore
        }
      }
    },
  };
}

export const secureLocalStorage = createEncryptedStorage('local');
export const secureSessionStorage = createEncryptedStorage('session');

export function isEncryptedEnvelope(raw: string | null): boolean {
  return typeof raw === 'string' && raw.startsWith(ENVELOPE_PREFIX);
}
