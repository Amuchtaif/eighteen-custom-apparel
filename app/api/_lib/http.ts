/**
 * Shared helpers for API Route Handlers (server-only).
 * Folder `_lib` is private in the App Router: it never becomes a route.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { PoolConnection } from 'mysql2/promise';
import { queryOne, withTransaction } from '@/lib/db';
import { getSessionFromRequest, isAllowedRole } from '@/lib/auth';
import type { AuthSession } from '@/lib/types';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function jsonError(status: number, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ success: false, message, ...extra }, { status });
}

/** Maps any thrown error to a safe JSON response. Never leaks SQL/stack details to the client. */
export function handleApiError(error: any, context: string) {
  if (error instanceof HttpError) {
    return jsonError(error.status, error.message);
  }
  switch (error?.code) {
    case 'ER_DUP_ENTRY':
      return jsonError(409, 'Data dengan nilai unik yang sama sudah terdaftar.');
    case 'ER_NO_REFERENCED_ROW':
    case 'ER_NO_REFERENCED_ROW_2':
      return jsonError(422, 'Data referensi (relasi) tidak ditemukan.');
    case 'ER_ROW_IS_REFERENCED':
    case 'ER_ROW_IS_REFERENCED_2':
      return jsonError(409, 'Data masih digunakan oleh data lain dan tidak dapat dihapus.');
    case 'ER_DATA_TOO_LONG':
      return jsonError(422, 'Salah satu isian melebihi panjang maksimum.');
  }
  console.error(`[API] ${context}:`, error);
  return jsonError(500, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}

/** Reads a JSON object body. Invalid / non-object JSON -> 400. */
export async function readJson(req: NextRequest): Promise<Record<string, any>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, 'Format data (JSON) tidak valid.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Body request harus berupa objek JSON.');
  }
  return body as Record<string, any>;
}

/**
 * RBAC groups, aligned with the role names that really exist in table `roles`
 * (Super Admin, Owner, Admin, Karyawan, Customer, Finance). Effective access is unchanged
 * from TASK-IMP-001: names that never existed (HRD, Production, Produksi, Keuangan) were dropped.
 * Whether 'Karyawan' may update production stages is a PM decision (DB-13) — not granted here.
 */
export const ROLE_GROUPS = {
  management: ['Super Admin', 'Owner'],
  admin: ['Super Admin', 'Owner', 'Admin'],
  hr: ['Super Admin', 'Owner'],
  hrRead: ['Super Admin', 'Owner', 'Admin'],
  masterData: ['Super Admin', 'Owner', 'Admin'],
  finance: ['Super Admin', 'Owner', 'Finance'],
  reports: ['Super Admin', 'Owner', 'Finance', 'Admin'],
  production: ['Super Admin', 'Owner', 'Admin'],
};

/** Roles only Super Admin / Owner may assign or manage. */
export const PRIVILEGED_ROLES = ['Super Admin', 'Owner'];

/**
 * Verifies the JWT cookie AND re-checks the account in the database, so a
 * deactivated / deleted user or a changed role takes effect immediately
 * (the JWT itself lives 7 days). Throws HttpError 401/403.
 */
export async function requireSession(req: NextRequest, allowedRoles?: string[]): Promise<AuthSession> {
  const tokenSession = getSessionFromRequest(req);
  if (!tokenSession) throw new HttpError(401, 'Unauthorized. Silakan login terlebih dahulu.');

  const row = await queryOne<any>(
    `SELECT u.id, u.name, u.email, u.role_id, r.name AS role_name,
            (SELECT e.status FROM employees e WHERE e.user_id = u.id AND e.deleted_at IS NULL ORDER BY e.id DESC LIMIT 1) AS employee_status
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = ? AND u.is_active = 1 AND u.deleted_at IS NULL`,
    [tokenSession.user.id]
  );
  if (!row || (row.employee_status && row.employee_status !== 'active')) {
    throw new HttpError(401, 'Sesi tidak berlaku. Akun nonaktif atau tidak ditemukan.');
  }
  if (String(row.role_name).toLowerCase() === 'customer') {
    throw new HttpError(403, 'Akses tidak diizinkan.');
  }

  const session: AuthSession = {
    user: {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      role_id: Number(row.role_id),
      role_name: row.role_name,
    },
  };

  if (allowedRoles && !isAllowedRole(session.user.role_name, allowedRoles)) {
    throw new HttpError(403, 'Forbidden. Anda tidak memiliki izin untuk aksi ini.');
  }
  return session;
}

// ---------- Input parsing ----------

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/** Positive integer id (route param / body). Invalid -> 400. */
export function parseId(value: unknown, field = 'ID'): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0) throw new HttpError(400, `${field} tidak valid.`);
  return n;
}

/** Optional foreign key: '', null, undefined, 0 -> null. */
export function parseOptionalId(value: unknown, field = 'ID'): number | null {
  if (isBlank(value) || value === 0 || value === '0' || value === 'null' || value === 'undefined') return null;
  return parseId(value, field);
}

export function parseNumber(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; integer?: boolean; required?: boolean; fallback?: number } = {}
): number {
  if (isBlank(value)) {
    if (opts.fallback !== undefined) return opts.fallback;
    throw new HttpError(422, `${field} wajib diisi.`);
  }
  if (typeof value !== 'number' && typeof value !== 'string') throw new HttpError(422, `${field} harus berupa angka.`);
  const n = Number(value);
  if (!Number.isFinite(n)) throw new HttpError(422, `${field} harus berupa angka.`);
  if (opts.integer && !Number.isInteger(n)) throw new HttpError(422, `${field} harus berupa bilangan bulat.`);
  if (opts.min !== undefined && n < opts.min) throw new HttpError(422, `${field} minimal ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw new HttpError(422, `${field} maksimal ${opts.max}.`);
  return n;
}

export function parseString(
  value: unknown,
  field: string,
  opts: { required?: boolean; max?: number; fallback?: string } = {}
): string {
  if (isBlank(value)) {
    if (opts.required) throw new HttpError(422, `${field} wajib diisi.`);
    return opts.fallback ?? '';
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw new HttpError(422, `${field} tidak valid.`);
  const s = String(value).trim();
  const max = opts.max ?? 255;
  if (s.length > max) throw new HttpError(422, `${field} maksimal ${max} karakter.`);
  return s;
}

/** YYYY-MM-DD and a real calendar date. */
export function parseDate(value: unknown, field: string, opts: { required?: boolean } = {}): string | null {
  if (isBlank(value)) {
    if (opts.required) throw new HttpError(422, `${field} wajib diisi.`);
    return null;
  }
  const s = String(value).trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new HttpError(422, `${field} harus berformat YYYY-MM-DD.`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) {
    throw new HttpError(422, `${field} bukan tanggal yang valid.`);
  }
  return s;
}

/** HH:MM or HH:MM:SS -> HH:MM:SS */
export function parseTime(value: unknown, field: string): string {
  const s = isBlank(value) ? '' : String(value).trim();
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
  if (!m) throw new HttpError(422, `${field} harus berformat HH:MM.`);
  return `${m[1]}:${m[2]}:${m[3] ?? '00'}`;
}

/** true/1/'1'/'true'/'on' -> 1, everything else -> 0. Blank -> fallback. */
export function toFlag(value: unknown, fallback: 0 | 1 = 1): 0 | 1 {
  if (value === undefined || value === null || value === '') return fallback;
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'on' ? 1 : 0;
}

export function parseEmail(value: unknown, field = 'Email', required = true): string | null {
  const s = parseString(value, field, { required, max: 255 }).toLowerCase();
  if (!s) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new HttpError(422, `${field} tidak valid.`);
  return s;
}

// ---------- Database helpers ----------

/** Transaction on one pooled connection (implementation owned by ORACLE in lib/db.ts). */
export { withTransaction };

export async function txQuery<T = any>(conn: PoolConnection, sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await conn.query(sql, params);
  return rows as T[];
}

export async function txQueryOne<T = any>(conn: PoolConnection, sql: string, params: any[] = []): Promise<T | null> {
  const rows = await txQuery<T>(conn, sql, params);
  return rows[0] || null;
}

const SEQUENCE_TARGETS = {
  order: { table: 'orders', column: 'kode_order' },
  invoice: { table: 'invoices', column: 'invoice_number' },
  employee: { table: 'employees', column: 'employee_code' },
} as const;

/**
 * Next document number `${prefix}NNNN` based on MAX(existing suffix), not COUNT(*),
 * so deleted rows never cause a duplicate code. Locks the scanned range inside the transaction.
 */
export async function nextSequenceCode(
  conn: PoolConnection,
  target: keyof typeof SEQUENCE_TARGETS,
  prefix: string,
  pad = 4
): Promise<string> {
  const { table, column } = SEQUENCE_TARGETS[target];
  const row = await txQueryOne<any>(
    conn,
    `SELECT COALESCE(MAX(CAST(SUBSTRING(${column}, ?) AS UNSIGNED)), 0) AS max_seq
       FROM ${table} WHERE ${column} LIKE ? FOR UPDATE`,
    [prefix.length + 1, `${prefix}%`]
  );
  const next = Number(row?.max_seq || 0) + 1;
  return `${prefix}${String(next).padStart(pad, '0')}`;
}

/** Retries a unit of work on duplicate code / deadlock races (max 3 attempts). */
export async function retryOnConflict<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: any;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      if (!['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error?.code)) throw error;
    }
  }
  throw lastError;
}
