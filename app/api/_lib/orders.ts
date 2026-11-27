import type { PoolConnection } from 'mysql2/promise';
import { HttpError, parseNumber, parseString, parseDate, parseOptionalId, txQueryOne } from './http';
import { money } from './production';
import { sanitizeNotesHtml } from './sanitize';

/** Validates the editable order fields shared by POST and PUT. */
export function parseOrderPayload(data: Record<string, any>) {
  const qtyEsti = parseNumber(data.qty_esti, 'Estimasi qty', { min: 1, max: 100000, integer: true, fallback: 1 });
  const totalTagihan = money(parseNumber(data.total_tagihan, 'Total tagihan', { min: 0, max: 1e12, fallback: 0 }));
  const dp = money(parseNumber(data.dp, 'DP', { min: 0, max: 1e12, fallback: 0 }));
  if (dp > totalTagihan) throw new HttpError(422, 'DP tidak boleh melebihi total tagihan.');

  const deadline = parseDate(data.deadline, 'Deadline', { required: true }) as string;

  return {
    nama_team: parseString(data.nama_team, 'Nama tim', { required: true, max: 255 }),
    bahan: parseString(data.bahan, 'Bahan', { max: 255, fallback: 'Dryfit' }),
    deadline,
    package_id: parseOptionalId(data.package_id, 'Paket'),
    qty_esti: qtyEsti,
    total_tagihan: totalTagihan,
    dp,
    lokasi_produksi: parseString(data.lokasi_produksi, 'Lokasi produksi', { max: 255, fallback: 'Kantor Produksi' }),
    designer_id: parseOptionalId(data.designer_id, 'Designer'),
    operator_print_id: parseOptionalId(data.operator_print_id, 'Operator print'),
    penjahit_id: parseOptionalId(data.penjahit_id, 'Penjahit'),
    qc_id: parseOptionalId(data.qc_id, 'QC'),
    catatan: sanitizeNotesHtml(parseString(data.catatan, 'Catatan', { max: 60000 })),
    /** PUT only overwrites notes when the client explicitly sends `catatan` (BH-16 lost update). */
    catatan_provided: Object.prototype.hasOwnProperty.call(data, 'catatan'),
  };
}

/** Ensures referenced package / staff users exist (staff columns have FKs added by ORACLE). */
export async function assertOrderReferences(conn: PoolConnection, o: ReturnType<typeof parseOrderPayload>) {
  if (o.package_id) {
    const pkg = await txQueryOne(conn, 'SELECT id FROM packages WHERE id = ?', [o.package_id]);
    if (!pkg) throw new HttpError(422, 'Paket tidak ditemukan.');
  }
  const staffIds = [o.designer_id, o.operator_print_id, o.penjahit_id, o.qc_id].filter((v): v is number => !!v);
  for (const id of Array.from(new Set(staffIds))) {
    const u = await txQueryOne(conn, 'SELECT id FROM users WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!u) throw new HttpError(422, `Staf produksi (user #${id}) tidak ditemukan.`);
  }
}
