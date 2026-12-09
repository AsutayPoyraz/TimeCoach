// src/lib/supabase.ts
// İstemci tarafı Supabase istemcisi ve kimlik doğrulama yardımcısı.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import publicSupabaseConfig from '../../supabase-applet-config.json';

const viteEnv =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env) ||
  {};
const supabaseUrl = (viteEnv.VITE_SUPABASE_URL || publicSupabaseConfig?.url || '').trim();
const supabaseAnonKey = (
  viteEnv.VITE_SUPABASE_ANON_KEY ||
  publicSupabaseConfig?.publishableKey ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface SupabaseAuthSettings {
  external?: {
    email?: boolean;
    google?: boolean;
  };
}

export async function fetchSupabaseAuthSettings(): Promise<SupabaseAuthSettings | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    });
    if (!res.ok) return null;
    return (await res.json()) as SupabaseAuthSettings;
  } catch {
    return null;
  }
}
