import type { PoolConnection } from 'mysql2/promise';
import { isAllowedRole } from '@/lib/auth';
import type { AuthSession } from '@/lib/types';
import { HttpError, parseOptionalId, parseId, txQueryOne, PRIVILEGED_ROLES } from './http';

export const EMPLOYEE_STATUSES = ['active', 'inactive'] as const;

export function parseEmployeeRefs(data: Record<string, any>) {
  return {
    position_id: parseOptionalId(data.position_id, 'Jabatan'),
    department_id: parseOptionalId(data.department_id, 'Departemen'),
    office_id: parseOptionalId(data.office_id, 'Kantor'),
    work_shift_id: parseOptionalId(data.work_shift_id, 'Shift kerja'),
  };
}

/** Role must exist, be active, and not be 'Customer'. Returns the role row. */
export async function loadAssignableRole(conn: PoolConnection, roleIdRaw: unknown) {
  const roleId = parseId(roleIdRaw, 'Role');
  const role = await txQueryOne<any>(conn, 'SELECT id, name, is_active FROM roles WHERE id = ?', [roleId]);
  if (!role || Number(role.is_active) !== 1) throw new HttpError(422, 'Role tidak ditemukan atau nonaktif.');
  if (String(role.name).toLowerCase() === 'customer') {
    throw new HttpError(422, 'Role Customer tidak dapat diberikan kepada karyawan.');
  }
  return role;
}

/** BH-02: only Super Admin / Owner may grant a privileged role or touch a privileged account. */
export function assertCanManageRole(session: AuthSession, roleName: string, what: string) {
  if (isAllowedRole(roleName, PRIVILEGED_ROLES) && !isAllowedRole(session.user.role_name, PRIVILEGED_ROLES)) {
    throw new HttpError(403, `Forbidden. Hanya Super Admin atau Owner yang dapat ${what}.`);
  }
}

export async function assertRefsExist(conn: PoolConnection, refs: ReturnType<typeof parseEmployeeRefs>) {
  const checks: [number | null, string, string][] = [
    [refs.position_id, 'positions', 'Jabatan'],
    [refs.department_id, 'departments', 'Departemen'],
    [refs.office_id, 'offices', 'Kantor'],
    [refs.work_shift_id, 'work_shifts', 'Shift kerja'],
  ];
  for (const [id, table, label] of checks) {
    if (!id) continue;
    const row = await txQueryOne(conn, `SELECT id FROM ${table} WHERE id = ?`, [id]);
    if (!row) throw new HttpError(422, `${label} tidak ditemukan.`);
  }
}
