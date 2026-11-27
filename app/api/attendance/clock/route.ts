import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { calculateDistanceHaversine } from '@/lib/utils';
import {
  requireSession,
  readJson,
  handleApiError,
  parseNumber,
  parseString,
  withTransaction,
  txQueryOne,
  HttpError,
} from '../../_lib/http';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const body = await readJson(req);

    const action = body.action;
    if (action !== 'check_in' && action !== 'check_out') {
      throw new HttpError(422, "Aksi absensi harus 'check_in' atau 'check_out'.");
    }
    // Strict numeric validation: NaN/strings must never reach the geofence check (NaN > radius === false).
    const latitude = parseNumber(body.latitude, 'Latitude', { min: -90, max: 90 });
    const longitude = parseNumber(body.longitude, 'Longitude', { min: -180, max: 180 });
    const notes = parseString(body.notes, 'Catatan', { max: 1000 });
    const hasSelfie = Boolean(body.selfie_data);

    // The office is always the employee's assigned office; a client-supplied office_id is ignored (anti-spoofing).
    const employee = await queryOne<any>(
      `SELECT e.id, e.status, e.office_id, e.work_shift_id,
              o.name AS office_name, o.latitude AS office_lat, o.longitude AS office_lng, o.radius_meter,
              ws.start_time, ws.late_tolerance_minutes
         FROM employees e
         LEFT JOIN offices o ON e.office_id = o.id
         LEFT JOIN work_shifts ws ON e.work_shift_id = ws.id
        WHERE e.user_id = ? AND e.deleted_at IS NULL
        ORDER BY e.id DESC LIMIT 1`,
      [session.user.id]
    );

    if (!employee) {
      throw new HttpError(403, 'Akun Anda belum terdaftar sebagai karyawan. Hubungi HRD/Admin untuk didaftarkan.');
    }
    if (employee.status !== 'active') {
      throw new HttpError(403, 'Status karyawan Anda nonaktif.');
    }
    if (!employee.office_id || employee.office_lat === null || employee.office_lng === null) {
      throw new HttpError(422, 'Lokasi kantor Anda belum dikonfigurasi. Hubungi HRD/Admin.');
    }

    const officeLat = Number(employee.office_lat);
    const officeLng = Number(employee.office_lng);
    const radius = Number(employee.radius_meter ?? 100);
    const distance = calculateDistanceHaversine(latitude, longitude, officeLat, officeLng);

    if (!Number.isFinite(distance) || distance > radius) {
      return NextResponse.json(
        {
          success: false,
          message: `Di luar radius kantor ${employee.office_name || 'Eighteen'} (${distance} meter). Maksimal radius: ${radius} meter.`,
          distance,
          radius,
        },
        { status: 422 }
      );
    }

    // Lock the employee row so a double click cannot create two check-ins for the same day (DB-17).
    const result = await withTransaction(async (conn) => {
      await conn.query('SELECT id FROM employees WHERE id = ? FOR UPDATE', [employee.id]);
      const todayAttendance = await txQueryOne<any>(
        conn, `SELECT id, check_out_time FROM attendances
          WHERE employee_id = ? AND check_in_time >= CURDATE() AND check_in_time < CURDATE() + INTERVAL 1 DAY
          ORDER BY id DESC LIMIT 1`,
        [employee.id]
      );

      if (action === 'check_in') {
        if (todayAttendance) throw new HttpError(409, 'Anda sudah melakukan absen masuk hari ini.');

        // Late = now (DB time, WIB) is after shift start + tolerance. Tolerance 0 is respected.
        const lateRow = employee.start_time
          ? await txQueryOne<any>(conn, 'SELECT TIME(NOW()) > ADDTIME(?, SEC_TO_TIME(? * 60)) AS is_late', [
              employee.start_time,
              Number(employee.late_tolerance_minutes ?? 15),
            ])
          : null;
        const status = lateRow && Number(lateRow.is_late) === 1 ? 'Terlambat' : 'Hadir';

        await conn.query(
          `INSERT INTO attendances (
             employee_id, office_id, work_shift_id, check_in_time, check_in_latitude, check_in_longitude,
             check_in_distance, check_in_photo, attendance_status, notes, ip_address, user_agent, created_at, updated_at
           ) VALUES (?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            employee.id,
            employee.office_id,
            employee.work_shift_id,
            latitude,
            longitude,
            distance,
            hasSelfie ? 'selfie_captured' : null,
            status,
            notes,
            (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 255) || null,
            (req.headers.get('user-agent') || '').slice(0, 1000) || null,
          ]
        );
        return {
          message: `Absen masuk berhasil tercatat (${status}). Jarak: ${distance}m.`,
          status,
        };
      }

      if (!todayAttendance) throw new HttpError(409, 'Anda belum melakukan absen masuk hari ini.');
      if (todayAttendance.check_out_time) throw new HttpError(409, 'Anda sudah melakukan absen keluar hari ini.');

      await conn.query(
        `UPDATE attendances SET
           check_out_time = NOW(), check_out_latitude = ?, check_out_longitude = ?,
           check_out_distance = ?, check_out_photo = ?, updated_at = NOW()
         WHERE id = ?`,
        [latitude, longitude, distance, hasSelfie ? 'selfie_out_captured' : null, todayAttendance.id]
      );
      return { message: `Absen keluar berhasil dicatat. Jarak: ${distance}m. Selamat beristirahat!`, status: undefined };
    });

    return NextResponse.json({ success: true, message: result.message, status: result.status, distance });
  } catch (error) {
    return handleApiError(error, 'POST /api/attendance/clock');
  }
}
