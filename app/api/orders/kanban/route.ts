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
} from '../../_lib/http';
import { PROGRESS_KEYS, PRODUCTION_STAGES, isProductionStage, flagsForStage } from '../../_lib/production';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.production);
    const body = await readJson(req);
    const orderId = parseId(body.order_id, 'ID pesanan');
    const stage = typeof body.stage === 'string' ? body.stage.trim() : '';
    if (!isProductionStage(stage)) {
      throw new HttpError(400, `Tahapan tidak valid. Pilihan: ${PRODUCTION_STAGES.join(', ')}.`);
    }

    const flags = flagsForStage(stage);

    await withTransaction(async (conn) => {
      const order = await txQueryOne<any>(
        conn, 'SELECT id FROM orders WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
        [orderId]
      );
      if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');

      await conn.query('UPDATE orders SET status_produksi = ?, updated_at = NOW() WHERE id = ?', [stage, orderId]);
      await conn.query(
        `INSERT INTO production_progress (order_id, print_status, press_status, pola_status, jahit_status, finish_status, created_at, updated_at)
         VALUES (?, 0, 0, 0, 0, 0, NOW(), NOW())
         ON DUPLICATE KEY UPDATE order_id = order_id`,
        [orderId]
      );

      // DB-05: keep the original completion time, set NOW() for newly completed stages, clear undone ones.
      const sets = PROGRESS_KEYS.map(
        (k) =>
          `${k}_status = ${flags[k]}, ${k}_at = ${flags[k] ? `COALESCE(${k}_at, NOW())` : 'NULL'}`
      ).join(', ');
      await conn.query(`UPDATE production_progress SET ${sets}, updated_at = NOW() WHERE order_id = ?`, [orderId]);

      await conn.query(
        `INSERT INTO production_progress_histories (order_id, user_id, stage, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, NOW(), NOW())`,
        [orderId, session.user.id, stage, `Pesanan dipindahkan ke tahapan ${stage} via Kanban Board`]
      );
    });

    return NextResponse.json({ success: true, message: `Pesanan berhasil dipindahkan ke tahapan ${stage}.` });
  } catch (error) {
    return handleApiError(error, 'POST /api/orders/kanban');
  }
}
