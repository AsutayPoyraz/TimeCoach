// src/db/inMemorySql.ts
// Bellek içi Drizzle ORM yedeği için SQL WHERE değerlendirici ve onConflict hedef çözücü.

import type { SQL } from 'drizzle-orm';

export interface SqlColumnResolver {
  resolveColumnKey: (col: unknown) => string | null;
}

function extractStringChunksText(chunks: unknown[]): string {
  const parts: string[] = [];
  for (const c of chunks) {
    if (
      c &&
      typeof c === 'object' &&
      'value' in c &&
      Array.isArray((c as { value?: unknown[] }).value)
    ) {
      for (const s of (c as { value: unknown[] }).value) {
        if (typeof s === 'string') {
          parts.push(s);
        }
      }
    }
  }
  return parts.join(' ').toLowerCase();
}

function toComparable(val: unknown): number | string | boolean | null | undefined {
  if (val instanceof Date) {
    return val.getTime();
  }
  if (
    typeof val === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)
  ) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') {
    return val;
  }
  return val == null ? (val as null | undefined) : String(val);
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  const ca = toComparable(a);
  const cb = toComparable(b);
  return ca === cb;
}

function sqlLikeToRegex(pattern: string, caseInsensitive: boolean): RegExp {
  let regexStr = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      regexStr += pattern[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    } else if (ch === '%') {
      regexStr += '.*';
    } else if (ch === '_') {
      regexStr += '.';
    } else {
      regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  regexStr += '$';
  return new RegExp(regexStr, caseInsensitive ? 'is' : 's');
}

function isParamChunk(c: unknown): c is { value?: unknown } {
  if (c == null) return false;
  if (typeof c === 'string' || typeof c === 'number' || typeof c === 'boolean' || c instanceof Date) {
    return true;
  }
  if (typeof c !== 'object') return false;
  if ('queryChunks' in c || Array.isArray(c)) return false;
  if ('name' in c && 'table' in c) return false;
  return (
    (c.constructor?.name === 'Param' || 'encoder' in c) &&
    'value' in c
  );
}

function getChunkParamValue(c: { value?: unknown } | unknown): unknown {
  if (c && typeof c === 'object' && !(c instanceof Date) && 'value' in c) {
    return (c as { value?: unknown }).value;
  }
  return c;
}

export function evaluateSqlWhere(
  row: Record<string, unknown>,
  expr: SQL | undefined,
  resolver: SqlColumnResolver
): boolean {
  if (!expr) return true;
  const chunks = (expr as unknown as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return true;

  const nestedSqls = chunks.filter(
    (c): c is SQL => Boolean(c && typeof c === 'object' && 'queryChunks' in c)
  );
  if (nestedSqls.length > 0) {
    const text = extractStringChunksText(chunks);
    if (text.trim().startsWith('not') && nestedSqls.length === 1) {
      return !evaluateSqlWhere(row, nestedSqls[0], resolver);
    }
    const hasOr = /\bor\b/.test(text);
    return hasOr
      ? nestedSqls.some((sub) => evaluateSqlWhere(row, sub, resolver))
      : nestedSqls.every((sub) => evaluateSqlWhere(row, sub, resolver));
  }

  const colChunk = chunks.find(
    (c) => Boolean(c && typeof c === 'object' && 'name' in c && 'table' in c)
  );
  const key = resolver.resolveColumnKey(colChunk);
  if (!key) return true;

  const opText = extractStringChunksText(chunks);
  const rowVal = row[key];

  const arrayParamChunk = chunks.find((c) => Array.isArray(c)) as
    | Array<{ value?: unknown }>
    | undefined;
  if (arrayParamChunk) {
    const allowed = arrayParamChunk.map((p) => getChunkParamValue(p));
    const inList = allowed.some((item) => valuesEqual(rowVal, item));
    return opText.includes('not in') ? !inList : inList;
  }

  if (/\bis not null\b/.test(opText)) {
    return rowVal !== null && rowVal !== undefined;
  }
  if (/\bis null\b/.test(opText)) {
    return rowVal === null || rowVal === undefined;
  }

  const paramChunks = chunks.filter(isParamChunk);
  if (/\bnot in\b/.test(opText)) {
    const vals = paramChunks.map((p) => getChunkParamValue(p));
    return !vals.some((item) => valuesEqual(rowVal, item));
  }
  if (/\bin\b/.test(opText)) {
    const vals = paramChunks.map((p) => getChunkParamValue(p));
    return vals.some((item) => valuesEqual(rowVal, item));
  }

  const paramChunk = paramChunks[0];
  if (paramChunk === undefined) {
    return true;
  }
  const targetVal = getChunkParamValue(paramChunk);

  if (/\bilike\b/.test(opText)) {
    if (rowVal == null) return false;
    return sqlLikeToRegex(String(targetVal ?? ''), true).test(String(rowVal));
  }
  if (/\blike\b/.test(opText)) {
    if (rowVal == null) return false;
    return sqlLikeToRegex(String(targetVal ?? ''), false).test(String(rowVal));
  }
  if (opText.includes('<=') ) {
    if (rowVal == null || targetVal == null) return false;
    return (toComparable(rowVal) as number | string) <= (toComparable(targetVal) as number | string);
  }
  if (opText.includes('>=')) {
    if (rowVal == null || targetVal == null) return false;
    return (toComparable(rowVal) as number | string) >= (toComparable(targetVal) as number | string);
  }
  if (opText.includes('<>') || opText.includes('!=')) {
    return !valuesEqual(rowVal, targetVal);
  }
  if (opText.includes('<')) {
    if (rowVal == null || targetVal == null) return false;
    return (toComparable(rowVal) as number | string) < (toComparable(targetVal) as number | string);
  }
  if (opText.includes('>')) {
    if (rowVal == null || targetVal == null) return false;
    return (toComparable(rowVal) as number | string) > (toComparable(targetVal) as number | string);
  }

  return valuesEqual(rowVal, targetVal);
}

export function resolveConflictTargetKeys(
  target: unknown,
  resolver: SqlColumnResolver
): string[] {
  if (!target) return [];
  const targets = Array.isArray(target) ? target : [target];
  return targets
    .map((t) => resolver.resolveColumnKey(t))
    .filter((k): k is string => Boolean(k));
}
