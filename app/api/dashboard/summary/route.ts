import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireSession, handleApiError, ROLE_GROUPS } from '../../_lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    // Executive dashboard (incl. revenue) — same audience as the /dashboard menu.
    await requireSession(req, ROLE_GROUPS.admin);

    // Deleted orders excluded (DB-02); "today" = CURDATE() in the DB session timezone (WIB).
    const [stats] = await query<any>(
      `SELECT
         COALESCE(SUM(total_tagihan), 0) AS total_revenue,
         COUNT(*) AS total_orders,
         COALESCE(SUM(status_produksi <> 'Selesai'), 0) AS active_orders,
         COALESCE(SUM(status_produksi = 'Selesai'), 0) AS completed_orders,
         COALESCE(SUM(status_produksi <> 'Selesai' AND deadline < CURDATE()), 0) AS delayed_orders
       FROM orders
       WHERE deleted_at IS NULL`
    );
    const [attRow] = await query<any>(
      `SELECT COUNT(*) AS today_attendance FROM attendances
        WHERE check_in_time >= CURDATE() AND check_in_time < CURDATE() + INTERVAL 1 DAY`
    );

    const recentOrders = await query<any>(
      `SELECT o.id, o.kode_order, o.nama_team, o.bahan, o.qty_esti, o.deadline, o.status_produksi, o.total_tagihan,
              c.company_name as customer_name
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.deleted_at IS NULL
       ORDER BY o.id DESC LIMIT 6`
    );

    const stagesBreakdown = await query<any>(
      `SELECT status_produksi as stage, COUNT(*) as count
       FROM orders
       WHERE deleted_at IS NULL
       GROUP BY status_produksi`
    );

    return NextResponse.json({
      success: true,
      stats: {
        total_revenue: Number(stats?.total_revenue || 0),
        total_orders: Number(stats?.total_orders || 0),
        active_orders: Number(stats?.active_orders || 0),
        completed_orders: Number(stats?.completed_orders || 0),
        delayed_orders: Number(stats?.delayed_orders || 0),
        today_attendance: Number(attRow?.today_attendance || 0),
      },
      recent_orders: recentOrders,
      stages_breakdown: stagesBreakdown.map((s) => ({ stage: s.stage, count: Number(s.count) })),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/dashboard/summary');
  }
}
