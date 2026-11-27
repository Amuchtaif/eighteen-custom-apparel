import { makeMasterDataHandlers } from '../../_lib/master-data';
import { parseString, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

const handlers = makeMasterDataHandlers({
  table: 'departments',
  label: 'Departemen',
  writeRoles: ROLE_GROUPS.masterData,
  parse: (b) => ({
    name: parseString(b.name, 'Nama departemen', { required: true, max: 255 }),
    description: parseString(b.description, 'Deskripsi', { max: 2000 }),
  }),
  usage: [['SELECT COUNT(*) AS c FROM employees WHERE department_id = ?', 'Departemen sedang digunakan oleh karyawan.']],
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
