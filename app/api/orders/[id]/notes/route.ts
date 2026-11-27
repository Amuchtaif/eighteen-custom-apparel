import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireSession, readJson, handleApiError, parseId, HttpError } from '../../../_lib/http';
import { sanitizeNotesHtml } from '../../../_lib/sanitize';

export const dynamic = 'force-dynamic';

const MAX_NOTES_LENGTH = 60000; // orders.catatan is TEXT (64 KB)

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req);
    const orderId = parseId(params.id, 'ID pesanan');

    const order = await queryOne<any>(
      'SELECT id, kode_order, nama_team, catatan FROM orders WHERE id = ? AND deleted_at IS NULL',
      [orderId]
    );
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');

    return NextResponse.json({
      success: true,
      order_id: order.id,
      kode_order: order.kode_order,
      nama_team: order.nama_team,
      notes_html: order.catatan || '',
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/orders/[id]/notes');
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    // Any back-office staff may write production notes (unchanged behaviour).
    await requireSession(req);
    const orderId = parseId(params.id, 'ID pesanan');
    const { notes_html } = await readJson(req);

    if (notes_html !== undefined && notes_html !== null && typeof notes_html !== 'string') {
      throw new HttpError(422, 'Catatan harus berupa teks.');
    }
    const notes = sanitizeNotesHtml((notes_html as string | null | undefined) || '');
    if (Buffer.byteLength(notes, 'utf8') > MAX_NOTES_LENGTH) {
      throw new HttpError(422, 'Catatan terlalu panjang (maksimal ±60 KB).');
    }

    const res: any = await query(
      'UPDATE orders SET catatan = ?, updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [notes, orderId]
    );
    if (!res.affectedRows) throw new HttpError(404, 'Pesanan tidak ditemukan.');

    return NextResponse.json({ success: true, message: 'Catatan produksi berhasil disimpan.' });
  } catch (error) {
    return handleApiError(error, 'PUT /api/orders/[id]/notes');
  }
}
