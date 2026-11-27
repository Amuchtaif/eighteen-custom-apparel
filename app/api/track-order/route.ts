import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { formatDate } from '@/lib/utils';
import { handleApiError, HttpError } from '../_lib/http';
import { enforceRateLimit } from '../_lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    enforceRateLimit(req, 'track-order', 30, 10 * 60 * 1000);

    const { searchParams } = new URL(req.url);
    const code = searchParams.get('code');
    if (!code || !code.trim()) {
      throw new HttpError(400, 'Silakan masukkan nomor pesanan.');
    }

    const rawInput = code.trim().slice(0, 50);
    const cleanPhone = rawInput.replace(/[^0-9]/g, '');

    const order = await queryOne<any>(
      `SELECT o.*, c.company_name, pp.print_status, pp.press_status, pp.pola_status, pp.jahit_status, pp.finish_status
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       LEFT JOIN production_progress pp ON o.id = pp.order_id
       WHERE o.deleted_at IS NULL
         AND (o.kode_order = ?
              OR c.phone = ?
              OR (LENGTH(?) >= 8 AND REPLACE(REPLACE(c.phone, '-', ''), ' ', '') = ?))
       ORDER BY o.id DESC LIMIT 1`,
      [rawInput, rawInput, cleanPhone, cleanPhone]
    );

    if (!order) {
      throw new HttpError(404, 'Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.');
    }

    const stageDefinitions = [
      { name: 'Antrian', label: 'Antrian Desain & Bahan', active: true },
      { name: 'Print', label: 'Printing Sublimasi', active: Boolean(order.print_status) },
      { name: 'Press', label: 'Press Pemanas Kain', active: Boolean(order.press_status) },
      { name: 'Pola', label: 'Pemotongan Pola', active: Boolean(order.pola_status) },
      { name: 'Jahit', label: 'Penjahitan Jersey', active: Boolean(order.jahit_status) },
      { name: 'Finish', label: 'Finishing & QC', active: Boolean(order.finish_status) },
      { name: 'Siap Kirim', label: 'Packing & Siap Kirim', active: order.status_produksi === 'Siap Kirim' || order.status_produksi === 'Selesai' },
      { name: 'Selesai', label: 'Pesanan Diterima', active: order.status_produksi === 'Selesai' },
    ];

    const isCompleted = order.status_produksi === 'Selesai';
    // The first stage not yet completed is shown as the one in progress.
    const firstPending = stageDefinitions.findIndex((s) => !(isCompleted || s.active));
    const stages = stageDefinitions.map((s, idx) => ({
      name: s.name,
      label: s.label,
      status: isCompleted || s.active ? 'completed' : idx === firstPending ? 'active' : 'pending',
    }));

    return NextResponse.json({
      success: true,
      order: {
        order_number: order.kode_order,
        team_name: order.nama_team,
        status: order.status_produksi,
        bahan: order.bahan,
        qty: order.qty_esti,
        date: formatDate(order.tanggal_masuk),
        deadline: formatDate(order.deadline),
      },
      stages,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/track-order');
  }
}
