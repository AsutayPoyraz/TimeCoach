// src/lib/liveToken.ts
// Canlı Sesli Koç oturum token imzalama ve doğrulama yardımcısı.
// Sabit gömülü secret kullanılmaz; ortam değişkeni yoksa süreç ömrüne bağlı rastgele secret üretilir.

import crypto from 'node:crypto';

let cachedEphemeralSecret: string | null = null;

function getLiveTokenSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() ||
    process.env.API_KEY_ENCRYPTION_SECRET?.trim() ||
    '';
  if (configured.length >= 16) {
    return configured;
  }
  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedEphemeralSecret;
}

export interface LiveSessionTokenPayload {
  exp: number;
  iat: number;
  scope: string;
}

export function signLiveSessionToken(params: {
  scope: string;
  ttlMs?: number;
}): { token: string; expiresAt: string } {
  const now = Date.now();
  const ttlMs = params.ttlMs ?? 5 * 60 * 1000;
  const exp = now + ttlMs;
  const payload = Buffer.from(
    JSON.stringify({ exp, iat: now, scope: params.scope } satisfies LiveSessionTokenPayload)
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getLiveTokenSecret()).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyLiveSessionToken(token: string | null | undefined): LiveSessionTokenPayload | null {
  if (typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= token.length - 1) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getLiveTokenSecret())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Partial<LiveSessionTokenPayload>;
    if (
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.scope !== 'string' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      exp: parsed.exp,
      iat: parsed.iat,
      scope: parsed.scope,
    };
  } catch {
    return null;
  }
}
