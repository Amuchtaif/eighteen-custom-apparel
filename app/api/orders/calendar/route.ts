import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { todayJakarta } from '@/lib/utils';
import { requireSession, handleApiError } from '../../_lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req);

    const orders = await query<any>(
      `SELECT id, kode_order, nama_team, bahan, deadline, qty_esti, status_produksi, lokasi_produksi
       FROM orders
       WHERE deadline IS NOT NULL AND deleted_at IS NULL
       ORDER BY deadline ASC`
    );

    const today = todayJakarta();
    const events = orders.map((o) => {
      const deadline = String(o.deadline).slice(0, 10);
      let color = '#0284c7'; // default blue
      if (o.status_produksi === 'Selesai') {
        color = '#10b981'; // emerald
      } else if (deadline < today) {
        color = '#ef4444'; // red overdue (date compare in WIB, takes priority over stage colours)
      } else if (o.status_produksi === 'Jahit') {
        color = '#d97706'; // amber
      } else if (o.status_produksi === 'Pola') {
        color = '#ea580c'; // orange
      }

      return {
        id: o.id.toString(),
        title: `${o.kode_order} • ${o.nama_team} (${o.qty_esti} pcs)`,
        start: deadline,
        allDay: true,
        backgroundColor: color,
        borderColor: color,
        extendedProps: {
          order_id: o.id,
          kode_order: o.kode_order,
          nama_team: o.nama_team,
          status_produksi: o.status_produksi,
          qty_esti: o.qty_esti,
          lokasi_produksi: o.lokasi_produksi,
        },
      };
    });

    return NextResponse.json({ success: true, events });
  } catch (error) {
    return handleApiError(error, 'GET /api/orders/calendar');
  }
}
