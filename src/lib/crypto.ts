// src/lib/crypto.ts
// Kullanıcıların girdiği AI API anahtarlarını veritabanında AES-256-GCM ile şifrelemek
// ve arayüzde yalnızca son 4 karakterini göstermek için sunucu tarafı güvenlik modülü.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

let ephemeralKey: Buffer | null = null;

export function isPersistentEncryptionSecretConfigured(): boolean {
  const secret =
    process.env.API_KEY_ENCRYPTION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  return Boolean(secret && secret.length >= 8);
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.API_KEY_ENCRYPTION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 8) {
    return createHash('sha256').update(`timecoach-aes:${secret}`).digest();
  }
  // Ortam değişkeni ayarlanmamışsa işlem ömrü boyunca geçerli rastgele 256-bit anahtar kullan
  if (!ephemeralKey) {
    ephemeralKey = randomBytes(32);
  }
  return ephemeralKey;
}

export function maskApiKey(rawKey: string): string {
  const clean = rawKey.trim();
  if (clean.length <= 4) {
    return '••••';
  }
  return `••••${clean.slice(-4)}`;
}

export function encryptApiKey(rawKey: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(rawKey.trim(), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptApiKey(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Şifreli API anahtarı biçimi geçersiz.');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
