import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { todayJakarta } from '@/lib/utils';
import {
  readJson,
  handleApiError,
  parseId,
  parseNumber,
  parseString,
  parseDate,
  parseEmail,
  withTransaction,
  txQueryOne,
  nextSequenceCode,
  retryOnConflict,
  HttpError,
} from '../_lib/http';
import { enforceRateLimit } from '../_lib/rate-limit';
import { sanitizeNotesHtml } from '../_lib/sanitize';

export const dynamic = 'force-dynamic';

const DEFAULT_PRICE_PER_PCS = 120000; // estimasi awal; harga final ditetapkan admin
const MIN_LEAD_DAYS = 3;

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

async function adminWhatsapp(): Promise<string | null> {
  const row = await queryOne<any>("SELECT value FROM settings WHERE `key` = 'whatsapp_number'");
  const raw = row?.value || process.env.NEXT_PUBLIC_WA_ADMIN || process.env.WA_ADMIN_NUMBER || '';
  const digits = String(raw).replace(/[^0-9]/g, '');
  return digits || null;
}

export async function GET() {
  try {
    const packages = await query('SELECT id, name, description FROM packages WHERE is_active = 1 ORDER BY id ASC');
    const materials = await query('SELECT id, name, description FROM materials ORDER BY id ASC');
    return NextResponse.json({
      success: true,
      packages,
      materials,
      whatsapp_number: await adminWhatsapp(),
      min_deadline: addDays(todayJakarta(), MIN_LEAD_DAYS),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/custom-order');
  }
}

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'custom-order', 5, 10 * 60 * 1000);
    const data = await readJson(req);

    const missing =
      !data.nama_pemesan || !data.no_wa || !data.paket_id || !data.estimasi_qty || !data.deadline;
    if (missing) {
      throw new HttpError(422, 'Nama pemesan, No. WhatsApp, Paket, Estimasi Qty, dan Deadline wajib diisi.');
    }

    const namaPemesan = parseString(data.nama_pemesan, 'Nama pemesan', { required: true, max: 150 });
    const noWa = parseString(data.no_wa, 'No. WhatsApp', { required: true, max: 20 }).replace(/[\s-]/g, '');
    if (!/^\+?\d{8,15}$/.test(noWa)) throw new HttpError(422, 'No. WhatsApp harus 8–15 digit angka.');
    const email = parseEmail(data.email, 'Email', false);
    const namaTim = parseString(data.nama_tim, 'Nama tim', { max: 150 }) || namaPemesan;
    const paketId = parseId(data.paket_id, 'Paket');
    const qty = parseNumber(data.estimasi_qty, 'Estimasi qty', { min: 1, max: 10000, integer: true });
    const deadline = parseDate(data.deadline, 'Deadline', { required: true }) as string;
    const today = todayJakarta();
    if (deadline < addDays(today, MIN_LEAD_DAYS)) {
      throw new HttpError(422, `Deadline minimal ${MIN_LEAD_DAYS} hari dari hari ini.`);
    }
    const bahan = parseString(data.bahan, 'Bahan', { max: 100, fallback: 'Dryfit' });
    const catatan = sanitizeNotesHtml(parseString(data.catatan_pesanan, 'Catatan', { max: 5000 }));
    const totalTagihan = qty * DEFAULT_PRICE_PER_PCS;

    const kodeOrder = await retryOnConflict(() =>
      withTransaction(async (conn) => {
        const pkg = await txQueryOne(conn, 'SELECT id FROM packages WHERE id = ? AND is_active = 1', [paketId]);
        if (!pkg) throw new HttpError(422, 'Paket tidak tersedia.');

        // Find customer by phone, else by e-mail (customers.email is UNIQUE — DB-11), else create.
        let customer = await txQueryOne<any>(
          conn, 'SELECT id FROM customers WHERE phone = ? AND deleted_at IS NULL ORDER BY id ASC LIMIT 1',
          [noWa]
        );
        if (!customer && email) {
          customer = await txQueryOne<any>(conn, 'SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
        }
        if (!customer) {
          const [custResult]: any = await conn.query(
            `INSERT INTO customers (company_name, contact_person, phone, email, created_at, updated_at)
             VALUES (?, ?, ?, ?, NOW(), NOW())`,
            [namaTim, namaPemesan, noWa, email]
          );
          customer = { id: custResult.insertId };
        }

        const code = await nextSequenceCode(conn, 'order', `ORD-${today.slice(0, 4)}${today.slice(5, 7)}-`);
        const [insertResult]: any = await conn.query(
          `INSERT INTO orders (
             kode_order, customer_id, nama_team, bahan, tanggal_masuk, deadline,
             package_id, qty_esti, qty_tink, total_tagihan, dp, sisa_tagihan,
             status_pembayaran, status_produksi, source, lokasi_produksi, catatan, created_at, updated_at
           ) VALUES (?, ?, ?, ?, CURDATE(), ?, ?, ?, 0, ?, 0, ?, 'Belum DP', 'Antrian', 'Landing Page', 'Kantor Produksi', ?, NOW(), NOW())`,
          [code, customer.id, namaTim, bahan, deadline, paketId, qty, totalTagihan, totalTagihan, catatan]
        );
        const orderId = insertResult.insertId;

        await conn.query(
          `INSERT INTO production_progress (order_id, print_status, press_status, pola_status, jahit_status, finish_status, created_at, updated_at)
           VALUES (?, 0, 0, 0, 0, 0, NOW(), NOW())`,
          [orderId]
        );
        await conn.query(
          `INSERT INTO production_progress_histories (order_id, user_id, stage, status, notes, created_at, updated_at)
           VALUES (?, NULL, 'Antrian', 1, 'Pesanan masuk dari formulir custom order (landing page)', NOW(), NOW())`,
          [orderId]
        );
        return code;
      })
    );

    const waMessage = encodeURIComponent(
      `Halo Admin Eighteen, saya telah mengisi formulir custom order dengan Nomor Pesanan: *${kodeOrder}* untuk Tim: *${namaTim}*. Mohon konfirmasinya. Terima kasih.`
    );

    const waNumber = await adminWhatsapp();
    return NextResponse.json({
      success: true,
      message: 'Pesanan custom berhasil dikirim!',
      order_number: kodeOrder,
      whatsapp_url: waNumber ? `https://wa.me/${waNumber}?text=${waMessage}` : null,
      redirect_url: `/custom-order/success?order_number=${encodeURIComponent(kodeOrder)}`,
    });
  } catch (error) {
    return handleApiError(error, 'POST /api/custom-order');
  }
}
