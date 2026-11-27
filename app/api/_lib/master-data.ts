import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  withTransaction,
  txQueryOne,
  toFlag,
  HttpError,
} from './http';

type Fields = Record<string, unknown>;

export interface MasterDataConfig {
  /** Fixed table name (never user input). */
  table: 'departments' | 'positions' | 'roles' | 'offices' | 'work_shifts';
  label: string;
  /** Roles allowed to read. Defaults to `writeRoles` when omitted. */
  readRoles?: string[];
  /** Roles allowed to create/update/delete. */
  writeRoles: string[];
  /** Validates the body and returns the column values (without is_active). */
  parse: (body: Record<string, any>) => Fields;
  /** Usage checks before delete: [sql returning column `c`, message]. */
  usage: [string, string][];
  /** Optional guard for system rows (e.g. core roles). */
  guard?: (existing: any, next: Fields | null, isActive: 0 | 1 | null) => void;
}

export function makeMasterDataHandlers(cfg: MasterDataConfig) {
  const ctx = (m: string) => `${m} /api/settings/${cfg.table}`;

  async function GET(req: NextRequest) {
    try {
      await requireSession(req, cfg.readRoles ?? cfg.writeRoles);
      const data = await query(`SELECT * FROM ${cfg.table} ORDER BY id ASC`);
      return NextResponse.json({ success: true, data });
    } catch (error) {
      return handleApiError(error, ctx('GET'));
    }
  }

  async function POST(req: NextRequest) {
    try {
      await requireSession(req, cfg.writeRoles);
      const body = await readJson(req);
      const fields = cfg.parse(body);
      const isActive = toFlag(body.is_active, 1);
      cfg.guard?.(null, fields, isActive);

      const cols = [...Object.keys(fields), 'is_active'];
      const [res]: any = await withTransaction((conn) =>
        conn.query(
          `INSERT INTO ${cfg.table} (${cols.map((c) => `\`${c}\``).join(', ')}, created_at, updated_at)
           VALUES (${cols.map(() => '?').join(', ')}, NOW(), NOW())`,
          [...Object.values(fields), isActive]
        )
      );
      return NextResponse.json(
        { success: true, message: `${cfg.label} berhasil ditambahkan.`, data: { id: res.insertId, ...fields, is_active: isActive } },
        { status: 201 }
      );
    } catch (error) {
      return handleApiError(error, ctx('POST'));
    }
  }

  async function PUT(req: NextRequest) {
    try {
      await requireSession(req, cfg.writeRoles);
      const body = await readJson(req);
      const id = parseId(body.id, `ID ${cfg.label.toLowerCase()}`);
      const fields = cfg.parse(body);
      // BH-36: a missing is_active keeps the current value instead of silently deactivating.
      const isActive = body.is_active === undefined || body.is_active === null || body.is_active === '' ? null : toFlag(body.is_active);

      await withTransaction(async (conn) => {
        const existing = await txQueryOne<any>(conn, `SELECT * FROM ${cfg.table} WHERE id = ? FOR UPDATE`, [id]);
        if (!existing) throw new HttpError(404, `${cfg.label} tidak ditemukan.`);
        cfg.guard?.(existing, fields, isActive);

        const sets = Object.keys(fields).map((c) => `\`${c}\` = ?`);
        await conn.query(
          `UPDATE ${cfg.table} SET ${sets.join(', ')}, is_active = COALESCE(?, is_active), updated_at = NOW() WHERE id = ?`,
          [...Object.values(fields), isActive, id]
        );
      });
      return NextResponse.json({ success: true, message: `${cfg.label} berhasil diperbarui.` });
    } catch (error) {
      return handleApiError(error, ctx('PUT'));
    }
  }

  async function DELETE(req: NextRequest) {
    try {
      await requireSession(req, cfg.writeRoles);
      const id = parseId(new URL(req.url).searchParams.get('id'), `ID ${cfg.label.toLowerCase()}`);

      await withTransaction(async (conn) => {
        const existing = await txQueryOne<any>(conn, `SELECT * FROM ${cfg.table} WHERE id = ? FOR UPDATE`, [id]);
        if (!existing) throw new HttpError(404, `${cfg.label} tidak ditemukan.`);
        cfg.guard?.(existing, null, null);
        for (const [sql, message] of cfg.usage) {
          const row = await txQueryOne<any>(conn, sql, [id]);
          if (Number(row?.c || 0) > 0) throw new HttpError(409, message);
        }
        await conn.query(`DELETE FROM ${cfg.table} WHERE id = ?`, [id]);
      });
      return NextResponse.json({ success: true, message: `${cfg.label} berhasil dihapus.` });
    } catch (error) {
      return handleApiError(error, ctx('DELETE'));
    }
  }

  return { GET, POST, PUT, DELETE };
}
