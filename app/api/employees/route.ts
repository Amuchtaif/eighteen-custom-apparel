import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { todayJakarta } from '@/lib/utils';
import {
  requireSession,
  readJson,
  handleApiError,
  parseString,
  parseEmail,
  parseDate,
  withTransaction,
  txQueryOne,
  nextSequenceCode,
  retryOnConflict,
  HttpError,
  ROLE_GROUPS,
} from '../_lib/http';
import { parseEmployeeRefs, loadAssignableRole, assertCanManageRole, assertRefsExist } from '../_lib/employees';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ROLE_GROUPS.hrRead);

    const employees = await query<any>(
      `SELECT e.*, u.name, u.email, u.phone, u.is_active AS user_is_active,
              r.name as role_name,
              p.name as position_name,
              d.name as department_name,
              o.name as office_name,
              ws.name as shift_name
       FROM employees e
       JOIN users u ON e.user_id = u.id
       LEFT JOIN roles r ON e.role_id = r.id
       LEFT JOIN positions p ON e.position_id = p.id
       LEFT JOIN departments d ON e.department_id = d.id
       LEFT JOIN offices o ON e.office_id = o.id
       LEFT JOIN work_shifts ws ON e.work_shift_id = ws.id
       WHERE e.deleted_at IS NULL AND u.deleted_at IS NULL
       ORDER BY e.id DESC`
    );

    return NextResponse.json({ success: true, data: employees });
  } catch (error) {
    return handleApiError(error, 'GET /api/employees');
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.hr);
    const data = await readJson(req);

    const name = parseString(data.name, 'Nama', { required: true, max: 255 });
    const email = parseEmail(data.email, 'Email') as string;
    const phone = parseString(data.phone, 'No. HP', { max: 30 });
    const password = typeof data.password === 'string' ? data.password : '';
    if (password.length < 8 || password.length > 100) {
      throw new HttpError(422, 'Password wajib diisi, minimal 8 karakter.');
    }
    const refs = parseEmployeeRefs(data);
    const joinDate = parseDate(data.join_date, 'Tanggal bergabung') || todayJakarta();
    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await retryOnConflict(() =>
      withTransaction(async (conn) => {
        const role = await loadAssignableRole(conn, data.role_id);
        assertCanManageRole(session, role.name, 'menetapkan role tersebut');
        await assertRefsExist(conn, refs);

        const dupe = await txQueryOne(conn, 'SELECT id FROM users WHERE email = ?', [email]);
        if (dupe) throw new HttpError(409, 'Email sudah terdaftar untuk pengguna lain.');

        const today = todayJakarta();
        const employeeCode = await nextSequenceCode(conn, 'employee', `EMP-${today.slice(0, 4)}${today.slice(5, 7)}-`);

        const [userRes]: any = await conn.query(
          `INSERT INTO users (name, email, password, phone, role_id, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())`,
          [name, email, hashedPassword, phone || null, role.id]
        );
        const [empRes]: any = await conn.query(
          `INSERT INTO employees (
             user_id, employee_code, role_id, position_id, department_id,
             office_id, work_shift_id, join_date, status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())`,
          [userRes.insertId, employeeCode, role.id, refs.position_id, refs.department_id, refs.office_id, refs.work_shift_id, joinDate]
        );
        return { employeeCode, id: empRes.insertId };
      })
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Karyawan berhasil didaftarkan.',
        employee_code: result.employeeCode,
        id: result.id,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/employees');
  }
}
