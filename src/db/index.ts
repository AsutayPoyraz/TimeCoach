// src/db/index.ts
// PostgreSQL bağlantı havuzu (Object Method).
// SUPABASE_DB_* veya platform SQL_* değişkenleriyle çalışır; veritabanı yapılandırılmamışsa
// AI Studio ortamında uygulamanın çökmemesi için bellek içi (in-memory) Drizzle yedek katmanına geçer.

import fs from 'node:fs';
import path from 'node:path';
import { getTableName, isTable, type SQL } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { evaluateSqlWhere, resolveConflictTargetKeys } from './inMemorySql.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const schemaCapabilities = {
  focusSessionsMolaVerilenDk: true,
  odakOnayMolaVerilenDk: true,
  veliSozlesmeOdulCols: true,
  assignmentQuizTables: true,
  teacherTemplatesTable: true,
};

export function getFocusSessionColumns() {
  const base = {
    sessionId: schema.focusSessions.sessionId,
    blockId: schema.focusSessions.blockId,
    userId: schema.focusSessions.userId,
    hedefSureDk: schema.focusSessions.hedefSureDk,
    gerceklesenSure: schema.focusSessions.gerceklesenSure,
    gerceklesenSaniye: schema.focusSessions.gerceklesenSaniye,
    engellenenUygulamaSayisi: schema.focusSessions.engellenenUygulamaSayisi,
    kesintiNedeni: schema.focusSessions.kesintiNedeni,
    veliOnayDurumu: schema.focusSessions.veliOnayDurumu,
    baslangicZamani: schema.focusSessions.baslangicZamani,
    bitisZamani: schema.focusSessions.bitisZamani,
  };
  return schemaCapabilities.focusSessionsMolaVerilenDk
    ? { ...base, molaVerilenDk: schema.focusSessions.molaVerilenDk }
    : base;
}

export function getOdakOnayColumns() {
  const base = {
    istekId: schema.odakOnayIstekleri.istekId,
    ogrenciUserId: schema.odakOnayIstekleri.ogrenciUserId,
    blockId: schema.odakOnayIstekleri.blockId,
    hedefSureDk: schema.odakOnayIstekleri.hedefSureDk,
    gerceklesenSure: schema.odakOnayIstekleri.gerceklesenSure,
    gerceklesenSaniye: schema.odakOnayIstekleri.gerceklesenSaniye,
    engellenenUygulamaSayisi: schema.odakOnayIstekleri.engellenenUygulamaSayisi,
    kesintiNedeni: schema.odakOnayIstekleri.kesintiNedeni,
    markCompleted: schema.odakOnayIstekleri.markCompleted,
    durum: schema.odakOnayIstekleri.durum,
    veliNotu: schema.odakOnayIstekleri.veliNotu,
    createdAt: schema.odakOnayIstekleri.createdAt,
    yanitlanmaZamani: schema.odakOnayIstekleri.yanitlanmaZamani,
  };
  return schemaCapabilities.odakOnayMolaVerilenDk
    ? { ...base, molaVerilenDk: schema.odakOnayIstekleri.molaVerilenDk }
    : base;
}

export function getGoalContractColumns() {
  const base = {
    sozlesmeId: schema.veliHedefSozlesmeleri.sozlesmeId,
    ogrenciUserId: schema.veliHedefSozlesmeleri.ogrenciUserId,
    veliUserId: schema.veliHedefSozlesmeleri.veliUserId,
    haftalikOdakHedefDk: schema.veliHedefSozlesmeleri.haftalikOdakHedefDk,
    haftalikBlokHedef: schema.veliHedefSozlesmeleri.haftalikBlokHedef,
    ogrenciNotu: schema.veliHedefSozlesmeleri.ogrenciNotu,
    veliNotu: schema.veliHedefSozlesmeleri.veliNotu,
    ogrenciOnayi: schema.veliHedefSozlesmeleri.ogrenciOnayi,
    veliOnayi: schema.veliHedefSozlesmeleri.veliOnayi,
    updatedAt: schema.veliHedefSozlesmeleri.updatedAt,
  };
  return schemaCapabilities.veliSozlesmeOdulCols
    ? {
        ...base,
        odulHedefi: schema.veliHedefSozlesmeleri.odulHedefi,
        odulTeslimEdildi: schema.veliHedefSozlesmeleri.odulTeslimEdildi,
        odulTeslimTarihi: schema.veliHedefSozlesmeleri.odulTeslimTarihi,
      }
    : base;
}

export function parseDatabaseUrlConfig(rawUrl?: string | null): {
  connectionString: string;
  useSsl: boolean;
} | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
      return null;
    }
    const hostLower = parsed.hostname.toLowerCase();
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    const isLocal = hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '::1';
    const useSsl = sslMode === 'disable' ? false : sslMode ? true : !isLocal;
    return {
      connectionString: trimmed,
      useSsl,
    };
  } catch {
    return null;
  }
}

export const hasDatabaseConfig = (): boolean => {
  const supabaseHost = process.env.SUPABASE_DB_HOST?.trim();
  const sqlHost = process.env.SQL_HOST?.trim();
  const databaseUrl = parseDatabaseUrlConfig(process.env.DATABASE_URL);
  return Boolean(supabaseHost || sqlHost || databaseUrl);
};

export const createPool = () => {
  if (!global._postgresPool) {
    const supabaseHost = process.env.SUPABASE_DB_HOST?.trim();
    const sqlHost = process.env.SQL_HOST?.trim();
    const databaseUrlCfg =
      !supabaseHost && !sqlHost ? parseDatabaseUrlConfig(process.env.DATABASE_URL) : null;

    if (databaseUrlCfg) {
      global._postgresPool = new Pool({
        connectionString: databaseUrlCfg.connectionString,
        ...(databaseUrlCfg.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
        max: 10,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 15000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
        allowExitOnIdle: true,
      });
    } else {
      const host = supabaseHost || sqlHost;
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
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 15000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
        allowExitOnIdle: true,
      });
    }

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const isTransientIdleDisconnect =
        /Connection terminated unexpectedly|terminating connection|ECONNRESET|EPIPE|ETIMEDOUT/i.test(
          msg
        ) ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03' ||
        code === 'ECONNRESET';
      if (isTransientIdleDisconnect) {
        console.log(`[SQL Pool] Boştaki bağlantı havuz tarafından yenilendi (${msg}).`);
        return;
      }
      console.warn(`[SQL Pool] Boştaki istemci uyarısı: ${msg}`);
    });
  }
  return global._postgresPool;
};

interface ColumnMeta {
  key: string;
  primary: boolean;
  hasDefault: boolean;
  defaultValue: unknown;
  isDate: boolean;
}

interface TableMeta {
  name: string;
  rows: Array<Record<string, unknown>>;
  nextId: number;
  pkKey: string | null;
  columnsByRef: Map<object, ColumnMeta>;
  columnsBySqlName: Map<string, ColumnMeta>;
  columnsByKey: Map<string, ColumnMeta>;
}

function createInMemoryDrizzleMock(): NodePgDatabase<typeof schema> {
  const tables = new Map<string, TableMeta>();
  const globalColumnToKey = new Map<object, string>();

  for (const exportVal of Object.values(schema)) {
    if (!exportVal || typeof exportVal !== 'object' || !isTable(exportVal)) {
      continue;
    }
    const tableName = getTableName(exportVal);
    const meta: TableMeta = {
      name: tableName,
      rows: [],
      nextId: 1,
      pkKey: null,
      columnsByRef: new Map(),
      columnsBySqlName: new Map(),
      columnsByKey: new Map(),
    };

    for (const [key, col] of Object.entries(exportVal)) {
      if (!col || typeof col !== 'object' || !('name' in col)) continue;
      const typedCol = col as {
        name?: string;
        primary?: boolean;
        hasDefault?: boolean;
        default?: unknown;
        dataType?: string;
        columnType?: string;
      };
      if (typeof typedCol.name !== 'string') continue;
      const colMeta: ColumnMeta = {
        key,
        primary: Boolean(typedCol.primary),
        hasDefault: Boolean(typedCol.hasDefault),
        defaultValue: typedCol.default,
        isDate: typedCol.dataType === 'date' || typedCol.columnType === 'PgTimestamp',
      };
      if (colMeta.primary) {
        meta.pkKey = key;
      }
      meta.columnsByRef.set(col, colMeta);
      meta.columnsBySqlName.set(typedCol.name, colMeta);
      meta.columnsByKey.set(key, colMeta);
      globalColumnToKey.set(col, key);
    }

    tables.set(tableName, meta);
  }

  const isUnitTestRun =
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((arg) => arg === '--test');
  const dbFilePath = path.resolve(process.cwd(), '.data', 'timecoach-local-db.json');

  const hydrateFromDisk = () => {
    if (isUnitTestRun) return;
    try {
      if (!fs.existsSync(dbFilePath)) return;
      const raw = fs.readFileSync(dbFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<
        string,
        { nextId?: number; rows?: Array<Record<string, unknown>> }
      >;
      for (const [tableName, snapshot] of Object.entries(parsed)) {
        const meta = tables.get(tableName);
        if (!meta || !snapshot) continue;
        if (typeof snapshot.nextId === 'number' && Number.isFinite(snapshot.nextId)) {
          meta.nextId = snapshot.nextId;
        }
        if (Array.isArray(snapshot.rows)) {
          meta.rows = snapshot.rows.map((row) => {
            const hydrated: Record<string, unknown> = { ...row };
            for (const [colKey, colMeta] of meta.columnsByKey.entries()) {
              if (colMeta.isDate && typeof hydrated[colKey] === 'string') {
                const d = new Date(hydrated[colKey] as string);
                if (!Number.isNaN(d.getTime())) {
                  hydrated[colKey] = d;
                }
              }
            }
            return hydrated;
          });
        }
      }
    } catch {
      // Bozuk veya okunamayan yerel veritabanı dosyası varsa temiz başla
    }
  };

  const persistToDisk = () => {
    if (isUnitTestRun) return;
    try {
      const dir = path.dirname(dbFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const snapshot: Record<string, { nextId: number; rows: Array<Record<string, unknown>> }> = {};
      for (const [tableName, meta] of tables.entries()) {
        snapshot[tableName] = {
          nextId: meta.nextId,
          rows: meta.rows,
        };
      }
      const tmpPath = `${dbFilePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmpPath, dbFilePath);
    } catch {
      // Disk yazma hatasında sunucuyu durdurma
    }
  };

  hydrateFromDisk();

  const getMeta = (table: unknown): TableMeta => {
    const name = isTable(table) ? getTableName(table) : String(table);
    let meta = tables.get(name);
    if (!meta) {
      meta = {
        name,
        rows: [],
        nextId: 1,
        pkKey: 'id',
        columnsByRef: new Map(),
        columnsBySqlName: new Map(),
        columnsByKey: new Map(),
      };
      tables.set(name, meta);
    }
    return meta;
  };

  const resolveColumnKey = (meta: TableMeta, col: unknown): string | null => {
    if (!col || typeof col !== 'object') return null;
    const byRef = meta.columnsByRef.get(col) ?? globalColumnToKey.get(col);
    if (typeof byRef === 'string') return byRef;
    if (byRef && typeof byRef === 'object' && 'key' in byRef) return byRef.key;
    const sqlName = (col as { name?: string }).name;
    if (sqlName) {
      return meta.columnsBySqlName.get(sqlName)?.key ?? sqlName;
    }
    return null;
  };

  const evaluateWhere = (
    row: Record<string, unknown>,
    expr: SQL | undefined,
    meta: TableMeta
  ): boolean =>
    evaluateSqlWhere(row, expr, {
      resolveColumnKey: (col) => resolveColumnKey(meta, col),
    });

  const applyOrdering = (
    rows: Array<Record<string, unknown>>,
    orderExprs: unknown[],
    meta: TableMeta
  ) => {
    if (orderExprs.length === 0) return rows;
    const sorted = [...rows];
    sorted.sort((a, b) => {
      for (const expr of orderExprs) {
        let key: string | null = null;
        let isDesc = false;
        if (expr && typeof expr === 'object' && 'queryChunks' in expr) {
          const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
          const colChunk = chunks.find(
            (c) => Boolean(c && typeof c === 'object' && 'name' in c && 'table' in c)
          );
          key = resolveColumnKey(meta, colChunk);
          isDesc = chunks.some(
            (c) =>
              Boolean(c && typeof c === 'object' && 'value' in c) &&
              Array.isArray((c as { value?: unknown[] }).value) &&
              (c as { value: string[] }).value.some((v) => v.toLowerCase().includes('desc'))
          );
        } else {
          key = resolveColumnKey(meta, expr);
        }
        if (!key) continue;
        const av = a[key];
        const bv = b[key];
        const aNum = av instanceof Date ? av.getTime() : typeof av === 'number' ? av : String(av ?? '');
        const bNum = bv instanceof Date ? bv.getTime() : typeof bv === 'number' ? bv : String(bv ?? '');
        if (aNum < bNum) return isDesc ? 1 : -1;
        if (aNum > bNum) return isDesc ? -1 : 1;
      }
      return 0;
    });
    return sorted;
  };

  const projectRow = (
    row: Record<string, unknown>,
    projection: Record<string, unknown> | undefined,
    meta: TableMeta
  ) => {
    if (!projection) return { ...row };
    const out: Record<string, unknown> = {};
    for (const [alias, col] of Object.entries(projection)) {
      const key = resolveColumnKey(meta, col) ?? alias;
      out[alias] = row[key];
    }
    return out;
  };

  const makeRowWithDefaults = (meta: TableMeta, input: Record<string, unknown>) => {
    const row: Record<string, unknown> = {};
    for (const [key, colMeta] of meta.columnsByKey.entries()) {
      if (input[key] !== undefined) {
        row[key] = input[key];
      } else if (colMeta.primary) {
        row[key] = meta.nextId++;
      } else if (colMeta.hasDefault) {
        if (colMeta.isDate) {
          row[key] = new Date();
        } else if (colMeta.defaultValue !== undefined) {
          row[key] = colMeta.defaultValue;
        } else {
          row[key] = null;
        }
      } else {
        row[key] = null;
      }
    }
    for (const [k, v] of Object.entries(input)) {
      if (row[k] === undefined) {
        row[k] = v;
      }
    }
    return row;
  };

  const mockDb: Record<string, unknown> = {
    select(projection?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          const meta = getMeta(table);
          let whereExpr: SQL | undefined;
          let orderExprs: unknown[] = [];
          let limitCount: number | undefined;

          const run = async () => {
            let result = meta.rows.filter((r) => evaluateWhere(r, whereExpr, meta));
            result = applyOrdering(result, orderExprs, meta);
            if (typeof limitCount === 'number') {
              result = result.slice(0, limitCount);
            }
            return result.map((r) => projectRow(r, projection, meta));
          };

          const builder = {
            where(cond: SQL | undefined) {
              whereExpr = cond;
              return builder;
            },
            orderBy(...cols: unknown[]) {
              orderExprs = cols;
              return builder;
            },
            limit(n: number) {
              limitCount = n;
              return builder;
            },
            then<TResult1 = unknown, TResult2 = never>(
              onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
            ) {
              return run().then(onfulfilled, onrejected);
            },
          };
          return builder;
        },
      };
    },

    insert(table: unknown) {
      const meta = getMeta(table);
      return {
        values(input: Record<string, unknown> | Array<Record<string, unknown>>) {
          const items = Array.isArray(input) ? input : [input];
          let conflictCfg: { target?: unknown; set?: Record<string, unknown> } | null = null;
          let cachedExec: Promise<Array<Record<string, unknown>>> | null = null;

          const exec = () => {
            if (!cachedExec) {
              cachedExec = Promise.resolve().then(() => {
                const affected: Array<Record<string, unknown>> = [];
                const targetKeys = resolveConflictTargetKeys(conflictCfg?.target, {
                  resolveColumnKey: (col) => resolveColumnKey(meta, col),
                });

                for (const item of items) {
                  if (targetKeys.length > 0 && conflictCfg?.set) {
                    const existing = meta.rows.find((r) =>
                      targetKeys.every((k) => r[k] === item[k])
                    );
                    if (existing) {
                      for (const [k, v] of Object.entries(conflictCfg.set)) {
                        if (v !== undefined) existing[k] = v;
                      }
                      affected.push({ ...existing });
                      continue;
                    }
                  }
                  const created = makeRowWithDefaults(meta, item);
                  meta.rows.push(created);
                  affected.push({ ...created });
                }
                persistToDisk();
                return affected;
              });
            }
            return cachedExec;
          };

          const builder = {
            onConflictDoUpdate(cfg: { target?: unknown; set?: Record<string, unknown> }) {
              conflictCfg = cfg;
              return builder;
            },
            returning() {
              return exec();
            },
            then<TResult1 = unknown, TResult2 = never>(
              onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
            ) {
              return exec().then(onfulfilled, onrejected);
            },
          };
          return builder;
        },
      };
    },

    update(table: unknown) {
      const meta = getMeta(table);
      return {
        set(updates: Record<string, unknown>) {
          let whereExpr: SQL | undefined;
          let cachedExec: Promise<Array<Record<string, unknown>>> | null = null;

          const exec = () => {
            if (!cachedExec) {
              cachedExec = Promise.resolve().then(() => {
                const updatedRows: Array<Record<string, unknown>> = [];
                for (const row of meta.rows) {
                  if (evaluateWhere(row, whereExpr, meta)) {
                    for (const [k, v] of Object.entries(updates)) {
                      if (v !== undefined) {
                        row[k] = v;
                      }
                    }
                    updatedRows.push({ ...row });
                  }
                }
                if (updatedRows.length > 0) {
                  persistToDisk();
                }
                return updatedRows;
              });
            }
            return cachedExec;
          };

          const builder = {
            where(cond: SQL | undefined) {
              whereExpr = cond;
              return builder;
            },
            returning() {
              return exec();
            },
            then<TResult1 = unknown, TResult2 = never>(
              onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
            ) {
              return exec().then(onfulfilled, onrejected);
            },
          };
          return builder;
        },
      };
    },

    delete(table: unknown) {
      const meta = getMeta(table);
      let whereExpr: SQL | undefined;
      let cachedExec: Promise<Array<Record<string, unknown>>> | null = null;

      const exec = () => {
        if (!cachedExec) {
          cachedExec = Promise.resolve().then(() => {
            const deleted: Array<Record<string, unknown>> = [];
            const remaining: Array<Record<string, unknown>> = [];
            for (const row of meta.rows) {
              if (evaluateWhere(row, whereExpr, meta)) {
                deleted.push({ ...row });
              } else {
                remaining.push(row);
              }
            }
            meta.rows = remaining;
            if (deleted.length > 0) {
              persistToDisk();
            }
            return deleted;
          });
        }
        return cachedExec;
      };

      const builder = {
        where(cond: SQL | undefined) {
          whereExpr = cond;
          return builder;
        },
        returning() {
          return exec();
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return exec().then(onfulfilled, onrejected);
        },
      };
      return builder;
    },

    async transaction<T>(cb: (tx: NodePgDatabase<typeof schema>) => Promise<T>): Promise<T> {
      return cb(mockDb as unknown as NodePgDatabase<typeof schema>);
    },

    query: new Proxy(
      {},
      {
        get: () => ({
          findMany: async () => [],
          findFirst: async () => null,
          findUnique: async () => null,
          create: async (d: { data?: unknown }) => d?.data ?? {},
          update: async (d: { data?: unknown }) => d?.data ?? {},
          delete: async () => ({}),
        }),
      }
    ),
  };

  return mockDb as unknown as NodePgDatabase<typeof schema>;
}

let db: NodePgDatabase<typeof schema>;
try {
  if (!hasDatabaseConfig()) {
    throw new Error('No PostgreSQL host configured');
  }
  const pool = createPool();
  db = drizzle(pool, { schema });
} catch {
  console.warn('[AI Studio] Database not connected — using in-memory mock');
  db = createInMemoryDrizzleMock();
}

export { db };
