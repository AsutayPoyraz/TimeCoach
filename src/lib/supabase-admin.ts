// src/lib/supabase-admin.ts
// Sunucu tarafı Supabase Auth doğrulama istemcisi (JWT Access Token kontrolü).

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdmin: SupabaseClient | null = null;
let cachedKeySignature: string | null = null;

function readPublicSupabaseConfig(): { url?: string; publishableKey?: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'supabase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      return JSON.parse(raw) as { url?: string; publishableKey?: string };
    }
  } catch {
    // Genel yapılandırma dosyası yoksa ortam değişkenlerine bağlı kal
  }
  return {};
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const fallback = readPublicSupabaseConfig();
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    fallback.url ||
    ''
  ).trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    fallback.publishableKey ||
    ''
  ).trim();

  if (!url || !key) {
    return null;
  }

  const signature = `${url}|${key.slice(0, 16)}`;
  if (cachedAdmin && cachedKeySignature === signature) {
    return cachedAdmin;
  }

  cachedAdmin = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  cachedKeySignature = signature;
  return cachedAdmin;
}

export interface VerifiedSupabaseUser {
  uid: string;
  email: string;
  name?: string;
  rol?: 'ogrenci' | 'veli' | 'ogretmen';
  kvkkAcceptedAt?: string | null;
}

export async function verifySupabaseAccessToken(
  token: string
): Promise<VerifiedSupabaseUser> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('SUPABASE_CONFIG_MISSING');
  }

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    throw new Error('INVALID_SUPABASE_SESSION');
  }

  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  const nameCandidate =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.ad_soyad === 'string' && meta.ad_soyad) ||
    (typeof meta.name === 'string' && meta.name) ||
    undefined;
  const rawRole = typeof meta.rol === 'string' ? meta.rol.trim() : undefined;
  const rol =
    rawRole === 'ogrenci' || rawRole === 'veli' || rawRole === 'ogretmen'
      ? rawRole
      : undefined;
  const kvkkAcceptedAt =
    typeof meta.kvkk_accepted_at === 'string' && meta.kvkk_accepted_at.trim()
      ? meta.kvkk_accepted_at
      : null;

  return {
    uid: data.user.id,
    email: data.user.email ?? 'ogrenci@timecoach.app',
    name: nameCandidate,
    rol,
    kvkkAcceptedAt,
  };
}
