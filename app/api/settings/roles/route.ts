import { makeMasterDataHandlers } from '../../_lib/master-data';
import { parseString, HttpError, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

/**
 * BH-33: RBAC is name-based, so the roles the code depends on are locked:
 * they cannot be renamed, deactivated or deleted (description stays editable).
 */
const SYSTEM_ROLES = ['super admin', 'owner', 'admin', 'finance', 'karyawan', 'customer'];
const isSystemRole = (name: unknown) => SYSTEM_ROLES.includes(String(name || '').trim().toLowerCase());

const handlers = makeMasterDataHandlers({
  table: 'roles',
  label: 'Role',
  readRoles: ROLE_GROUPS.hrRead,
  writeRoles: ROLE_GROUPS.management,
  parse: (b) => ({
    name: parseString(b.name, 'Nama role', { required: true, max: 255 }),
    description: parseString(b.description, 'Deskripsi', { max: 255 }),
  }),
  guard: (existing, next, isActive) => {
    if (!existing) {
      if (next && isSystemRole(next.name)) throw new HttpError(409, 'Nama role tersebut sudah dipakai sistem.');
      return;
    }
    if (!isSystemRole(existing.name)) {
      if (next && isSystemRole(next.name)) throw new HttpError(409, 'Nama role tersebut sudah dipakai sistem.');
      return;
    }
    if (!next) throw new HttpError(409, `Role sistem "${existing.name}" tidak dapat dihapus.`);
    if (String(next.name).trim().toLowerCase() !== String(existing.name).toLowerCase()) {
      throw new HttpError(409, `Role sistem "${existing.name}" tidak dapat diganti namanya.`);
    }
    if (isActive === 0) throw new HttpError(409, `Role sistem "${existing.name}" tidak dapat dinonaktifkan.`);
    next.name = existing.name;
  },
  usage: [
    ['SELECT COUNT(*) AS c FROM users WHERE role_id = ?', 'Role sedang digunakan oleh pengguna dan tidak dapat dihapus.'],
    ['SELECT COUNT(*) AS c FROM employees WHERE role_id = ?', 'Role sedang digunakan oleh karyawan dan tidak dapat dihapus.'],
  ],
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
