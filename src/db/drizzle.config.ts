// src/db/drizzle.config.ts
// Drizzle Kit şema yönetim yapılandırması (Supabase PostgreSQL / Cloud SQL PostgreSQL).

import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const supabaseHost = process.env.SUPABASE_DB_HOST?.trim();
const sqlHost = supabaseHost || process.env.SQL_HOST;
const sqlPort = supabaseHost
  ? Number(process.env.SUPABASE_DB_PORT || '5432')
  : process.env.SQL_PORT
  ? Number(process.env.SQL_PORT)
  : 5432;
const sqlDbName = supabaseHost
  ? process.env.SUPABASE_DB_NAME || 'postgres'
  : process.env.SQL_DB_NAME;
const user = supabaseHost
  ? process.env.SUPABASE_DB_USER || 'postgres'
  : process.env.SQL_ADMIN_USER;
const password = supabaseHost
  ? process.env.SUPABASE_DB_PASSWORD
  : process.env.SQL_ADMIN_PASSWORD;
const useSsl = Boolean(supabaseHost) || process.env.SQL_SSL === 'true';

if (!sqlHost) {
  throw new Error('SUPABASE_DB_HOST or SQL_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SUPABASE_DB_NAME or SQL_DB_NAME must be set in environment variables.');
}
if (!user) {
  throw new Error('SUPABASE_DB_USER or SQL_ADMIN_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SUPABASE_DB_PASSWORD or SQL_ADMIN_PASSWORD must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    port: sqlPort,
    user: user,
    password: password,
    database: sqlDbName,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  },
  verbose: true,
});
