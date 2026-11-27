import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { calculateDeadlineInfo, todayJakarta } from '@/lib/utils';
import {
  requireSession,
  readJson,
  handleApiError,
  parseId,
  parseDate,
  withTransaction,
  txQueryOne,
  nextSequenceCode,
  retryOnConflict,
  HttpError,
  ROLE_GROUPS,
} from '../_lib/http';
import { progressSummary, paymentStatus, money } from '../_lib/production';
import { parseOrderPayload, assertOrderReferences } from '../_lib/orders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req);

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().slice(0, 100);
    const tanggalMasuk = searchParams.get('tanggal_masuk') || '';
    const deadline = searchParams.get('deadline') || '';
    const packageId = searchParams.get('package_id') || '';
    const statusProduksi = searchParams.get('status_produksi') || '';
    const bahan = (searchParams.get('bahan') || '').trim().slice(0, 100);
    const customerId = searchParams.get('customer_id') || '';
    const lokasiProduksi = searchParams.get('lokasi_produksi') || '';

    const conditions: string[] = ['o.deleted_at IS NULL'];
    const params: any[] = [];

    if (search) {
      conditions.push('(o.kode_order LIKE ? OR o.nama_team LIKE ? OR c.company_name LIKE ?)');
      const wild = `%${search}%`;
      params.push(wild, wild, wild);
    }
    if (tanggalMasuk) {
      conditions.push('o.tanggal_masuk = ?');
      params.push(parseDate(tanggalMasuk, 'Filter tanggal masuk'));
    }
    if (deadline) {
      conditions.push('o.deadline = ?');
      params.push(parseDate(deadline, 'Filter deadline'));
    }
    if (packageId) {
      conditions.push('o.package_id = ?');
      params.push(parseId(packageId, 'Filter paket'));
    }
    if (statusProduksi) {
      conditions.push('o.status_produksi = ?');
      params.push(statusProduksi);
    }
    if (bahan) {
      conditions.push('o.bahan LIKE ?');
      params.push(`%${bahan}%`);
    }
    if (customerId) {
      conditions.push('o.customer_id = ?');
      params.push(parseId(customerId, 'Filter customer'));
    }
    if (lokasiProduksi) {
      conditions.push('o.lokasi_produksi = ?');
      params.push(lokasiProduksi);
    }

    const rawOrders = await query<any>(
      `SELECT
         o.*,
         c.company_name as customer_name,
         c.phone as customer_phone,
         p.name as package_name,
         pp.print_status, pp.print_at,
         pp.press_status, pp.press_at,
         pp.pola_status, pp.pola_at,
         pp.jahit_status, pp.jahit_at,
         pp.finish_status, pp.finish_at,
         u_des.name as designer_name,
         u_prt.name as operator_print_name,
         u_jht.name as penjahit_name,
         u_qc.name as qc_name
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       LEFT JOIN packages p ON o.package_id = p.id
       LEFT JOIN production_progress pp ON o.id = pp.order_id
       LEFT JOIN users u_des ON o.designer_id = u_des.id
       LEFT JOIN users u_prt ON o.operator_print_id = u_prt.id
       LEFT JOIN users u_jht ON o.penjahit_id = u_jht.id
       LEFT JOIN users u_qc ON o.qc_id = u_qc.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY o.id DESC`,
      params
    );

    const processedOrders = rawOrders.map((o) => {
      const deadlineInfo = calculateDeadlineInfo(o.deadline);
      const { completed, percentage } = progressSummary(o);
      return {
        ...o,
        print_status: Boolean(o.print_status),
        press_status: Boolean(o.press_status),
        pola_status: Boolean(o.pola_status),
        jahit_status: Boolean(o.jahit_status),
        finish_status: Boolean(o.finish_status),
        sisa_hari: deadlineInfo.daysLeft,
        sisa_hari_text: deadlineInfo.text,
        deadline_tier: deadlineInfo.tier,
        completed_stages_count: completed,
        progress_percent: percentage,
      };
    });

    // KPI widgets (deleted orders excluded; "today" in WIB)
    const [kpi] = await query<any>(
      `SELECT
         COALESCE(SUM(o.qty_esti), 0) AS total_qty,
         COALESCE(SUM(o.status_produksi <> 'Selesai'), 0) AS total_active,
         COALESCE(SUM(o.status_produksi IN ('Print','Press','Pola','Jahit','Finish','Siap Kirim','Proses Produksi')), 0) AS sedang_produksi,
         COALESCE(SUM(o.status_produksi = 'Selesai'), 0) AS selesai,
         COALESCE(SUM(o.status_produksi <> 'Selesai' AND o.deadline < ?), 0) AS terlambat
       FROM orders o
       WHERE o.deleted_at IS NULL`,
      [todayJakarta()]
    );
    const [premiumRow] = await query<any>(
      `SELECT COUNT(*) as premium FROM orders o JOIN packages p ON o.package_id = p.id
        WHERE o.deleted_at IS NULL AND p.name LIKE '%Premium%'`
    );

    const summary = {
      total_qty: Number(kpi?.total_qty || 0),
      total_active: Number(kpi?.total_active || 0),
      sedang_produksi: Number(kpi?.sedang_produksi || 0),
      selesai: Number(kpi?.selesai || 0),
      terlambat: Number(kpi?.terlambat || 0),
      premium: Number(premiumRow?.premium || 0),
    };

    const packages = await query('SELECT id, name FROM packages WHERE is_active = 1 ORDER BY name');
    const customers = await query('SELECT id, company_name FROM customers WHERE deleted_at IS NULL ORDER BY company_name');
    const materials = await query('SELECT id, name FROM materials ORDER BY name');
    const staffUsers = await query(
      'SELECT id, name, role_id FROM users WHERE is_active = 1 AND deleted_at IS NULL ORDER BY name'
    );

    return NextResponse.json({
      success: true,
      orders: processedOrders,
      summary,
      meta: {
        packages,
        customers,
        materials,
        locations: ['Kantor Produksi', 'Studio Desain'],
        staffUsers,
      },
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/orders');
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ROLE_GROUPS.admin);
    const data = await readJson(req);

    const customerId = parseId(data.customer_id, 'Customer');
    const order = parseOrderPayload(data);
    const tanggalMasuk = parseDate(data.tanggal_masuk, 'Tanggal masuk') || todayJakarta();
    if (order.deadline < tanggalMasuk) {
      throw new HttpError(422, 'Deadline tidak boleh sebelum tanggal masuk.');
    }
    const sisaTagihan = money(Math.max(0, order.total_tagihan - order.dp));
    const statusPembayaran = paymentStatus(order.total_tagihan, order.dp);

    const result = await retryOnConflict(() =>
      withTransaction(async (conn) => {
        const customer = await txQueryOne(conn, 'SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL', [customerId]);
        if (!customer) throw new HttpError(422, 'Customer tidak ditemukan.');
        await assertOrderReferences(conn, order);

        const today = todayJakarta();
        const kodeOrder = await nextSequenceCode(conn, 'order', `ORD-${today.slice(0, 4)}${today.slice(5, 7)}-`);

        const [insertResult]: any = await conn.query(
          `INSERT INTO orders (
             kode_order, customer_id, nama_team, bahan, tanggal_masuk, deadline,
             package_id, qty_esti, qty_tink, total_tagihan, dp, sisa_tagihan,
             status_pembayaran, status_produksi, source, lokasi_produksi,
             designer_id, operator_print_id, penjahit_id, qc_id, catatan, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'Antrian', 'Backoffice', ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            kodeOrder,
            customerId,
            order.nama_team,
            order.bahan,
            tanggalMasuk,
            order.deadline,
            order.package_id,
            order.qty_esti,
            order.total_tagihan,
            order.dp,
            sisaTagihan,
            statusPembayaran,
            order.lokasi_produksi,
            order.designer_id,
            order.operator_print_id,
            order.penjahit_id,
            order.qc_id,
            order.catatan,
          ]
        );
        const orderId = insertResult.insertId;

        await conn.query(
          `INSERT INTO production_progress (order_id, print_status, press_status, pola_status, jahit_status, finish_status, created_at, updated_at)
           VALUES (?, 0, 0, 0, 0, 0, NOW(), NOW())`,
          [orderId]
        );
        await conn.query(
          `INSERT INTO production_progress_histories (order_id, user_id, stage, status, notes, created_at, updated_at)
           VALUES (?, ?, 'Antrian', 1, 'Pesanan dibuat di sistem produksi', NOW(), NOW())`,
          [orderId, session.user.id]
        );
        return { orderId, kodeOrder };
      })
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Pesanan produksi berhasil dibuat.',
        order_id: result.orderId,
        kode_order: result.kodeOrder,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/orders');
  }
}
