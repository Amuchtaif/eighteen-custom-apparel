import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireSession, handleApiError, ROLE_GROUPS } from '../_lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ROLE_GROUPS.reports);

    // Calendar window: current month + 5 previous months (BH-49), deleted orders excluded.
    const monthlySales = await query<any>(
      `SELECT DATE_FORMAT(tanggal_masuk, '%Y-%m') as month,
              COUNT(*) as total_orders,
              COALESCE(SUM(total_tagihan), 0) as revenue,
              COALESCE(SUM(qty_esti), 0) as total_qty
       FROM orders
       WHERE deleted_at IS NULL
         AND tanggal_masuk >= DATE_FORMAT(CURDATE() - INTERVAL 5 MONTH, '%Y-%m-01')
       GROUP BY DATE_FORMAT(tanggal_masuk, '%Y-%m')
       ORDER BY month ASC`
    );

    const stages = await query<any>(
      `SELECT status_produksi as stage, COUNT(*) as count, COALESCE(SUM(qty_esti), 0) as qty
       FROM orders
       WHERE deleted_at IS NULL
       GROUP BY status_produksi`
    );

    const attendanceRecap = await query<any>(
      `SELECT attendance_status, COUNT(*) as count
       FROM attendances
       WHERE check_in_time >= CURDATE() - INTERVAL 30 DAY
       GROUP BY attendance_status`
    );

    return NextResponse.json({
      success: true,
      monthly_sales: monthlySales.map((m) => ({
        month: m.month,
        total_orders: Number(m.total_orders),
        revenue: Number(m.revenue),
        total_qty: Number(m.total_qty),
      })),
      stages_distribution: stages.map((s) => ({ stage: s.stage, count: Number(s.count), qty: Number(s.qty) })),
      attendance_recap: attendanceRecap.map((a) => ({ attendance_status: a.attendance_status, count: Number(a.count) })),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/reports');
  }
}
