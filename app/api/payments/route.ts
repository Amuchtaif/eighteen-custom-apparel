import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { formatRupiah } from '@/lib/utils';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  parseNumber,
  parseString,
  withTransaction,
  txQueryOne,
  HttpError,
  ROLE_GROUPS,
} from '../_lib/http';
import { invoiceStatus, paymentStatus, money } from '../_lib/production';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ROLE_GROUPS.finance);

    const payments = await query<any>(
      `SELECT p.*, i.invoice_number, i.total_amount, o.kode_order, o.nama_team, c.company_name as customer_name
       FROM payments p
       JOIN invoices i ON p.invoice_id = i.id
       JOIN orders o ON i.order_id = o.id
       LEFT JOIN customers c ON o.customer_id = c.id
       ORDER BY p.id DESC`
    );

    return NextResponse.json({ success: true, data: payments });
  } catch (error) {
    return handleApiError(error, 'GET /api/payments');
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireSession(req, ROLE_GROUPS.finance);
    const body = await readJson(req);

    const invoiceId = parseId(body.invoice_id, 'Invoice');
    const amount = money(parseNumber(body.amount, 'Nominal pembayaran', { min: 0.01, max: 1e12 }));
    const paymentMethod = parseString(body.payment_method, 'Metode pembayaran', { max: 50, fallback: 'cash' });
    const referenceNumber = parseString(body.reference_number, 'No. referensi', { max: 255 });
    const notes = parseString(body.notes, 'Catatan', { max: 2000 });

    const result = await withTransaction(async (conn) => {
      // Lock the invoice so two simultaneous payments cannot both pass the "remaining" check.
      const invoice = await txQueryOne<any>(conn, 'SELECT * FROM invoices WHERE id = ? FOR UPDATE', [invoiceId]);
      if (!invoice) throw new HttpError(404, 'Invoice tidak ditemukan.');

      const paidRow = await txQueryOne<any>(
        conn, 'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payments WHERE invoice_id = ?',
        [invoiceId]
      );
      const total = money(Number(invoice.total_amount || 0));
      const paidBefore = money(Number(paidRow?.total_paid || 0));
      const remaining = money(Math.max(0, total - paidBefore));

      if (remaining <= 0) throw new HttpError(422, 'Invoice ini sudah lunas.');
      if (amount > remaining) {
        throw new HttpError(422, `Nominal melebihi sisa tagihan (sisa ${formatRupiah(remaining)}).`);
      }

      await conn.query(
        `INSERT INTO payments (invoice_id, payment_date, amount, payment_method, reference_number, notes, created_at, updated_at)
         VALUES (?, CURDATE(), ?, ?, ?, ?, NOW(), NOW())`,
        [invoiceId, amount, paymentMethod, referenceNumber || null, notes || null]
      );

      const totalPaid = money(paidBefore + amount);
      const newStatus = invoiceStatus(total, totalPaid);
      await conn.query('UPDATE invoices SET status = ?, updated_at = NOW() WHERE id = ?', [newStatus, invoiceId]);

      // orders.dp = all money received for the order (initial DP is payment #1, see POST /api/invoices).
      await conn.query(
        `UPDATE orders SET dp = ?, sisa_tagihan = GREATEST(0, total_tagihan - ?), status_pembayaran = ?, updated_at = NOW()
          WHERE id = ?`,
        [totalPaid, totalPaid, paymentStatus(total, totalPaid), invoice.order_id]
      );
      return { newStatus, totalPaid, remaining: money(total - totalPaid) };
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Pembayaran berhasil dicatat.',
        invoice_status: result.newStatus,
        total_paid: result.totalPaid,
        remaining: result.remaining,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/payments');
  }
}
