import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isAllowedRole } from '@/lib/auth';
import { requireSession, handleApiError, parseDate, ROLE_GROUPS } from '../_lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession(req);

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().slice(0, 100);
    const date = parseDate(searchParams.get('date'), 'Filter tanggal');
    // Staff without HR/admin rights only ever see their own attendance (incl. GPS coordinates).
    // HR/admin can also request only their own rows with ?mine=1 (employee dashboard).
    const canSeeAll = isAllowedRole(session.user.role_name, ROLE_GROUPS.hrRead);
    const onlyMine = !canSeeAll || searchParams.get('mine') === '1';

    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (onlyMine) {
      conditions.push('e.user_id = ?');
      params.push(session.user.id);
    }
    if (search) {
      conditions.push('(u.name LIKE ? OR e.employee_code LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (date) {
      conditions.push('a.check_in_time >= ? AND a.check_in_time < ? + INTERVAL 1 DAY');
      params.push(date, date);
    }

    const attendances = await query<any>(
      `SELECT a.*,
              a.check_in_distance as distance_meters,
              a.attendance_status as status,
              e.employee_code, u.name as employee_name, o.name as office_name, ws.name as shift_name
       FROM attendances a
       JOIN employees e ON a.employee_id = e.id
       JOIN users u ON e.user_id = u.id
       LEFT JOIN offices o ON a.office_id = o.id
       LEFT JOIN work_shifts ws ON a.work_shift_id = ws.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.check_in_time DESC
       LIMIT 100`,
      params
    );

    return NextResponse.json({ success: true, data: attendances });
  } catch (error) {
    return handleApiError(error, 'GET /api/attendances');
  }
}
