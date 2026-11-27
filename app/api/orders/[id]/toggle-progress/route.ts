import { NextRequest, NextResponse } from 'next/server';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  withTransaction,
  txQueryOne,
  HttpError,
  ROLE_GROUPS,
} from '../../../_lib/http';
import { PROGRESS_KEYS, ProgressKey, STAGE_LABEL, statusFromFlags, progressSummary } from '../../../_lib/production';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.production);
    const orderId = parseId(params.id, 'ID pesanan');
    const body = await readJson(req);

    const stage = typeof body.stage === 'string' ? body.stage.trim().toLowerCase() : '';
    if (!(PROGRESS_KEYS as readonly string[]).includes(stage)) {
      throw new HttpError(400, 'Tahapan produksi tidak valid.');
    }
    if (typeof body.status !== 'boolean' && body.status !== 0 && body.status !== 1) {
      throw new HttpError(400, 'Status tahapan harus bernilai true/false.');
    }
    const key = stage as ProgressKey;
    const status = body.status === true || body.status === 1;
    const stageLabel = STAGE_LABEL[key];

    const result = await withTransaction(async (conn) => {
      const order = await txQueryOne<any>(
        conn, 'SELECT id, status_produksi FROM orders WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
        [orderId]
      );
      if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');

      await conn.query(
        `INSERT INTO production_progress (order_id, print_status, press_status, pola_status, jahit_status, finish_status, created_at, updated_at)
         VALUES (?, 0, 0, 0, 0, 0, NOW(), NOW())
         ON DUPLICATE KEY UPDATE order_id = order_id`,
        [orderId]
      );

      // Column names come from the whitelist above, never from raw input. Timestamp uses DB NOW() (WIB).
      await conn.query(
        `UPDATE production_progress
            SET ${key}_status = ?, ${key}_at = ${status ? 'NOW()' : 'NULL'}, updated_at = NOW()
          WHERE order_id = ?`,
        [status ? 1 : 0, orderId]
      );

      const progress = await txQueryOne<any>(conn, 'SELECT * FROM production_progress WHERE order_id = ?', [orderId]);
      const newStatus = statusFromFlags(progress, order.status_produksi);

      await conn.query('UPDATE orders SET status_produksi = ?, updated_at = NOW() WHERE id = ?', [newStatus, orderId]);
      await conn.query(
        `INSERT INTO production_progress_histories (order_id, user_id, stage, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          orderId,
          session.user.id,
          stageLabel,
          status ? 1 : 0,
          `Tahapan ${stageLabel} diubah menjadi ${status ? 'Selesai' : 'Belum Selesai'}`,
        ]
      );
      return { progress, newStatus };
    });

    const { completed, total, percentage } = progressSummary(result.progress);
    return NextResponse.json({
      success: true,
      message: `Tahapan ${stageLabel} berhasil diperbarui.`,
      progress: result.progress,
      order_status: result.newStatus,
      percentage,
      completed_count: completed,
      total_count: total,
    });
  } catch (error) {
    return handleApiError(error, 'POST /api/orders/[id]/toggle-progress');
  }
}
