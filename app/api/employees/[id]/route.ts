import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { queryOne } from '@/lib/db';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  parseString,
  parseEmail,
  withTransaction,
  txQueryOne,
  HttpError,
  ROLE_GROUPS,
} from '../../_lib/http';
import {
  EMPLOYEE_STATUSES,
  parseEmployeeRefs,
  loadAssignableRole,
  assertCanManageRole,
  assertRefsExist,
} from '../../_lib/employees';

export const dynamic = 'force-dynamic';

async function lockEmployee(conn: any, empId: number) {
  const emp = await txQueryOne<any>(
    conn, `SELECT e.id, e.user_id, e.status, r.name AS current_role_name
       FROM employees e
       JOIN users u ON u.id = e.user_id
       JOIN roles r ON r.id = u.role_id
      WHERE e.id = ? AND e.deleted_at IS NULL
      FOR UPDATE`,
    [empId]
  );
  if (!emp) throw new HttpError(404, 'Karyawan tidak ditemukan.');
  return emp;
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ROLE_GROUPS.hrRead);
    const empId = parseId(params.id, 'ID karyawan');

    const employee = await queryOne<any>(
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
       WHERE e.id = ? AND e.deleted_at IS NULL`,
      [empId]
    );
    if (!employee) throw new HttpError(404, 'Karyawan tidak ditemukan.');

    return NextResponse.json({ success: true, data: employee });
  } catch (error) {
    return handleApiError(error, 'GET /api/employees/[id]');
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.hr);
    const empId = parseId(params.id, 'ID karyawan');
    const data = await readJson(req);

    const name = parseString(data.name, 'Nama', { required: true, max: 255 });
    const email = parseEmail(data.email, 'Email') as string;
    const phone = parseString(data.phone, 'No. HP', { max: 30 });
    const password = typeof data.password === 'string' ? data.password : '';
    if (password && (password.length < 8 || password.length > 100)) {
      throw new HttpError(422, 'Password baru minimal 8 karakter.');
    }
    const status = data.status === undefined || data.status === '' ? 'active' : String(data.status);
    if (!(EMPLOYEE_STATUSES as readonly string[]).includes(status)) {
      throw new HttpError(422, "Status karyawan harus 'active' atau 'inactive'.");
    }
    const refs = parseEmployeeRefs(data);
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

    await withTransaction(async (conn) => {
      const emp = await lockEmployee(conn, empId);
      const role = await loadAssignableRole(conn, data.role_id);

      // BH-02: non-privileged actors may neither edit a privileged account nor grant a privileged role.
      assertCanManageRole(session, emp.current_role_name, 'mengubah akun Super Admin/Owner');
      assertCanManageRole(session, role.name, 'menetapkan role tersebut');

      const isSelf = Number(emp.user_id) === session.user.id;
      if (isSelf && status !== 'active') throw new HttpError(422, 'Anda tidak dapat menonaktifkan akun Anda sendiri.');
      if (isSelf && Number(role.id) !== session.user.role_id) {
        throw new HttpError(422, 'Anda tidak dapat mengubah role akun Anda sendiri.');
      }
      await assertRefsExist(conn, refs);

      const dupe = await txQueryOne(conn, 'SELECT id FROM users WHERE email = ? AND id <> ?', [email, emp.user_id]);
      if (dupe) throw new HttpError(409, 'Email sudah terdaftar untuk pengguna lain.');

      // BH-08: users.is_active follows the employee status so a deactivated employee cannot log in.
      await conn.query(
        `UPDATE users SET name = ?, email = ?, phone = ?, role_id = ?, is_active = ?,
                password = COALESCE(?, password), updated_at = NOW()
          WHERE id = ?`,
        [name, email, phone || null, role.id, status === 'active' ? 1 : 0, hashedPassword, emp.user_id]
      );
      await conn.query(
        `UPDATE employees SET role_id = ?, position_id = ?, department_id = ?, office_id = ?,
                work_shift_id = ?, status = ?, updated_at = NOW()
          WHERE id = ?`,
        [role.id, refs.position_id, refs.department_id, refs.office_id, refs.work_shift_id, status, empId]
      );
    });

    return NextResponse.json({ success: true, message: 'Data karyawan berhasil diperbarui.' });
  } catch (error) {
    return handleApiError(error, 'PUT /api/employees/[id]');
  }
}

/** Deactivates (not deletes) the employee and blocks the login account. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.hr);
    const empId = parseId(params.id, 'ID karyawan');

    await withTransaction(async (conn) => {
      const emp = await lockEmployee(conn, empId);
      assertCanManageRole(session, emp.current_role_name, 'menonaktifkan akun Super Admin/Owner');
      if (Number(emp.user_id) === session.user.id) {
        throw new HttpError(422, 'Anda tidak dapat menonaktifkan akun Anda sendiri.');
      }
      await conn.query("UPDATE employees SET status = 'inactive', updated_at = NOW() WHERE id = ?", [empId]);
      await conn.query('UPDATE users SET is_active = 0, updated_at = NOW() WHERE id = ?', [emp.user_id]);
    });

    return NextResponse.json({ success: true, message: 'Status karyawan dinonaktifkan.' });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/employees/[id]');
  }
}
