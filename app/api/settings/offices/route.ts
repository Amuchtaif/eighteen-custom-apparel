import { makeMasterDataHandlers } from '../../_lib/master-data';
import { parseNumber, parseString, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

const handlers = makeMasterDataHandlers({
  table: 'offices',
  label: 'Lokasi kantor',
  writeRoles: ROLE_GROUPS.masterData,
  parse: (b) => ({
    name: parseString(b.name, 'Nama kantor', { required: true, max: 255 }),
    address: parseString(b.address, 'Alamat', { max: 2000 }),
    // BH-37: NaN/null/'' coordinates are rejected instead of pointing the geofence to (0,0).
    latitude: parseNumber(b.latitude, 'Latitude', { min: -90, max: 90 }),
    longitude: parseNumber(b.longitude, 'Longitude', { min: -180, max: 180 }),
    radius_meter: parseNumber(b.radius_meter, 'Radius (meter)', { min: 10, max: 100000, integer: true, fallback: 100 }),
  }),
  usage: [['SELECT COUNT(*) AS c FROM employees WHERE office_id = ?', 'Lokasi kantor sedang digunakan oleh karyawan.']],
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
