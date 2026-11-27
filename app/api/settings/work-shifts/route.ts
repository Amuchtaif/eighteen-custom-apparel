import { makeMasterDataHandlers } from '../../_lib/master-data';
import { parseNumber, parseString, parseTime, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

const handlers = makeMasterDataHandlers({
  table: 'work_shifts',
  label: 'Shift kerja',
  writeRoles: ROLE_GROUPS.masterData,
  parse: (b) => ({
    name: parseString(b.name, 'Nama shift', { required: true, max: 255 }),
    start_time: parseTime(b.start_time, 'Jam mulai'),
    end_time: parseTime(b.end_time, 'Jam selesai'),
    // BH-20: 0 minutes is a valid tolerance (previously `|| 15` turned 0 into 15).
    late_tolerance_minutes: parseNumber(b.late_tolerance_minutes, 'Toleransi terlambat (menit)', {
      min: 0,
      max: 720,
      integer: true,
      fallback: 15,
    }),
  }),
  usage: [['SELECT COUNT(*) AS c FROM employees WHERE work_shift_id = ?', 'Shift kerja sedang digunakan oleh karyawan.']],
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
