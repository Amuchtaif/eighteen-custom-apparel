import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { todayJakarta } from '@/lib/utils';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  withTransaction,
  txQueryOne,
  nextSequenceCode,
  retryOnConflict,
  HttpError,
  ROLE_GROUPS,
} from '../_lib/http';
import { invoiceStatus, money } from '../_lib/production';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ROLE_GROUPS.finance);

    const invoices = await query<any>(
      `SELECT i.*, o.kode_order, o.nama_team, c.company_name as customer_name,
              COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id), 0) as total_paid
       FROM invoices i
       JOIN orders o ON i.order_id = o.id
       LEFT JOIN customers c ON o.customer_id = c.id
       ORDER BY i.id DESC`
    );

    return NextResponse.json({ success: true, data: invoices });
  } catch (error) {
    return handleApiError(error, 'GET /api/invoices');
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.finance);
    const body = await readJson(req);
    const orderId = parseId(body.order_id, 'ID pesanan');

    const result = await retryOnConflict(() =>
      withTransaction(async (conn) => {
        const order = await txQueryOne<any>(
          conn, 'SELECT id, total_tagihan, dp FROM orders WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
          [orderId]
        );
        if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');

        const existing = await txQueryOne<any>(conn, 'SELECT * FROM invoices WHERE order_id = ?', [orderId]);
        if (existing) return { existing };

        const total = money(Number(order.total_tagihan || 0));
        if (total <= 0) throw new HttpError(422, 'Total tagihan pesanan masih 0. Lengkapi harga pesanan sebelum menerbitkan invoice.');

        const today = todayJakarta();
        const invoiceNumber = await nextSequenceCode(conn, 'invoice', `INV-${today.slice(0, 4)}${today.slice(5, 7)}-`);
        const dp = money(Math.min(Number(order.dp || 0), total));

        const [res]: any = await conn.query(
          `INSERT INTO invoices (order_id, invoice_number, invoice_date, due_date, total_amount, status, created_at, updated_at)
           VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 14 DAY, ?, ?, NOW(), NOW())`,
          [orderId, invoiceNumber, total, invoiceStatus(total, dp)]
        );

        // DB-08 / BH-25: the DP already recorded on the order becomes the first payment,
        // so payments are the single source of truth for `orders.dp` from now on.
        if (dp > 0) {
          await conn.query(
            `INSERT INTO payments (invoice_id, payment_date, amount, payment_method, reference_number, notes, created_at, updated_at)
             VALUES (?, CURDATE(), ?, 'dp_awal', NULL, ?, NOW(), NOW())`,
            [res.insertId, dp, `DP awal dari data pesanan (dicatat otomatis oleh ${session.user.name})`]
          );
        }
        return { id: res.insertId, invoiceNumber };
      })
    );

    if ('existing' in result) {
      return NextResponse.json({ success: true, message: 'Invoice untuk pesanan ini sudah ada.', data: result.existing });
    }
    return NextResponse.json(
      {
        success: true,
        message: 'Faktur invoice berhasil diterbitkan.',
        data: { id: result.id, invoice_number: result.invoiceNumber },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/invoices');
  }
}
