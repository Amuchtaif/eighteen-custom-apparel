import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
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
import { parseOrderPayload, assertOrderReferences } from '../../_lib/orders';
import { paymentStatus, invoiceStatus, money } from '../../_lib/production';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req);
    const orderId = parseId(params.id, 'ID pesanan');

    const order = await queryOne<any>(
      `SELECT o.*, c.company_name as customer_name, c.phone as customer_phone, p.name as package_name,
              pp.print_status, pp.press_status, pp.pola_status, pp.jahit_status, pp.finish_status
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       LEFT JOIN packages p ON o.package_id = p.id
       LEFT JOIN production_progress pp ON o.id = pp.order_id
       WHERE o.id = ? AND o.deleted_at IS NULL`,
      [orderId]
    );
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');

    return NextResponse.json({ success: true, order });
  } catch (error) {
    return handleApiError(error, 'GET /api/orders/[id]');
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ROLE_GROUPS.admin);
    const orderId = parseId(params.id, 'ID pesanan');
    const data = await readJson(req);
    const order = parseOrderPayload(data);

    const result = await withTransaction(async (conn) => {
      const existing = await txQueryOne<any>(
        conn, 'SELECT id FROM orders WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
        [orderId]
      );
      if (!existing) throw new HttpError(404, 'Pesanan tidak ditemukan.');
      await assertOrderReferences(conn, order);

      // DB-08: once an invoice exists, payments are the single source of truth for `dp`.
      const invoice = await txQueryOne<any>(conn, 'SELECT id FROM invoices WHERE order_id = ? FOR UPDATE', [orderId]);
      let dp = order.dp;
      let dpLocked = false;
      if (invoice) {
        const paidRow = await txQueryOne<any>(
          conn, 'SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE invoice_id = ?',
          [invoice.id]
        );
        dp = money(Number(paidRow?.paid || 0));
        dpLocked = true;
        if (order.total_tagihan < dp) {
          throw new HttpError(422, 'Total tagihan tidak boleh lebih kecil dari jumlah yang sudah dibayar.');
        }
        await conn.query('UPDATE invoices SET total_amount = ?, status = ?, updated_at = NOW() WHERE id = ?', [
          order.total_tagihan,
          invoiceStatus(order.total_tagihan, dp),
          invoice.id,
        ]);
      }

      await conn.query(
        `UPDATE orders SET
           nama_team = ?, bahan = ?, deadline = ?, package_id = ?, qty_esti = ?,
           total_tagihan = ?, dp = ?, sisa_tagihan = ?, status_pembayaran = ?,
           lokasi_produksi = ?, designer_id = ?, operator_print_id = ?, penjahit_id = ?, qc_id = ?,
           catatan = IF(?, ?, catatan), updated_at = NOW()
         WHERE id = ?`,
        [
          order.nama_team,
          order.bahan,
          order.deadline,
          order.package_id,
          order.qty_esti,
          order.total_tagihan,
          dp,
          money(Math.max(0, order.total_tagihan - dp)),
          paymentStatus(order.total_tagihan, dp),
          order.lokasi_produksi,
          order.designer_id,
          order.operator_print_id,
          order.penjahit_id,
          order.qc_id,
          order.catatan_provided ? 1 : 0,
          order.catatan,
          orderId,
        ]
      );
      return { dpLocked };
    });

    return NextResponse.json({
      success: true,
      message: result.dpLocked
        ? 'Pesanan berhasil diperbarui. DP mengikuti total pembayaran pada invoice.'
        : 'Pesanan berhasil diperbarui.',
    });
  } catch (error) {
    return handleApiError(error, 'PUT /api/orders/[id]');
  }
}

/** DB-06: soft delete — invoices/payments are kept (no FK cascade), order disappears from all lists. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ROLE_GROUPS.admin);
    const orderId = parseId(params.id, 'ID pesanan');

    const res: any = await withTransaction(async (conn) => {
      const [r]: any = await conn.query(
        'UPDATE orders SET deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
        [orderId]
      );
      return r;
    });
    if (!res.affectedRows) throw new HttpError(404, 'Pesanan tidak ditemukan.');

    return NextResponse.json({ success: true, message: 'Pesanan berhasil dihapus.' });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/orders/[id]');
  }
}
