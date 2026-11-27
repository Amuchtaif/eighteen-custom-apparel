import { makeMasterDataHandlers } from '../../_lib/master-data';
import { parseString, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

// Note: table `positions` has no department_id column; a department_id sent by the form is ignored (BH-35).
const handlers = makeMasterDataHandlers({
  table: 'positions',
  label: 'Jabatan',
  writeRoles: ROLE_GROUPS.masterData,
  parse: (b) => ({
    name: parseString(b.name, 'Nama jabatan', { required: true, max: 255 }),
    description: parseString(b.description, 'Deskripsi', { max: 2000 }),
  }),
  usage: [['SELECT COUNT(*) AS c FROM employees WHERE position_id = ?', 'Jabatan sedang digunakan oleh karyawan.']],
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
