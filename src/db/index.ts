// src/db/index.ts
// PostgreSQL bağlantı havuzu (Object Method).
// SUPABASE_DB_* veya platform SQL_* değişkenleriyle çalışır; başlangıçta eager probe yapılmaz.

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const supabaseHost = process.env.SUPABASE_DB_HOST?.trim();
    const host = supabaseHost || process.env.SQL_HOST;
    const portRaw = supabaseHost
      ? process.env.SUPABASE_DB_PORT || '5432'
      : process.env.SQL_PORT;
    const port = portRaw ? Number(portRaw) : undefined;
    const user = supabaseHost
      ? process.env.SUPABASE_DB_USER || 'postgres'
      : process.env.SQL_USER;
    const password = supabaseHost
      ? process.env.SUPABASE_DB_PASSWORD
      : process.env.SQL_PASSWORD;
    const database = supabaseHost
      ? process.env.SUPABASE_DB_NAME || 'postgres'
      : process.env.SQL_DB_NAME;
    const useSsl = Boolean(supabaseHost) || process.env.SQL_SSL === 'true';

    global._postgresPool = new Pool({
      host,
      ...(port && Number.isFinite(port) ? { port } : {}),
      user,
      password,
      database,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
