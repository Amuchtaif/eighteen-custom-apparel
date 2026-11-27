import mysql from 'mysql2/promise';

// Simpan pool di globalThis agar tidak dibuat ulang setiap hot-reload (next dev)
// maupun per-route bundle. Tanpa ini, tiap reload membuat pool baru (10 koneksi)
// dan koneksi lama bocor sampai max_connections (151) habis.
const globalForDb = globalThis as unknown as { __eighteenDbPool?: mysql.Pool };

// Zona waktu sesi DB. Dipaksa eksplisit supaya NOW()/CURDATE() konsisten
// dengan zona bisnis (WIB) tanpa bergantung pada konfigurasi server MariaDB.
const DB_TIMEZONE = process.env.DB_TIMEZONE || '+07:00';

export function getDbPool(): mysql.Pool {
  if (!globalForDb.__eighteenDbPool) {
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = Number(process.env.DB_PORT || 3306);
    const user = process.env.DB_USER;
    const password = process.env.DB_PASSWORD;
    const database = process.env.DB_NAME;

    if (!user || !database) {
      throw new Error('Database credentials missing: DB_USER and DB_NAME must be set in environment.');
    }

    const pool = mysql.createPool({
      host,
      port,
      user,
      password: password ?? '',
      database,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 10000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      dateStrings: true,
      timezone: DB_TIMEZONE,
    });

    // Setiap koneksi baru: samakan time_zone sesi (perintah diantrekan sebelum query berikutnya).
    const safeTz = DB_TIMEZONE.replace(/[^+\-0-9:A-Za-z_/]/g, '');
    (pool as any).pool.on('connection', (conn: any) => {
      conn.query(`SET time_zone = '${safeTz}'`);
    });

    globalForDb.__eighteenDbPool = pool;
  }
  return globalForDb.__eighteenDbPool;
}

// pool.query() mengambil lalu melepas koneksi otomatis (tidak ada leak).
export async function query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const p = getDbPool();
  const [rows] = await p.query(sql, params);
  return rows as T[];
}

export async function queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] || null;
}

/**
 * Jalankan beberapa query dalam satu transaksi pada SATU koneksi.
 * Koneksi selalu dilepas di finally; rollback otomatis jika callback melempar error.
 *
 *   await withTransaction(async (tx) => {
 *     await tx.query('INSERT ...', [..]);
 *     await tx.query('UPDATE ...', [..]);
 *   });
 */
export async function withTransaction<R>(
  fn: (tx: mysql.PoolConnection) => Promise<R>
): Promise<R> {
  const conn = await getDbPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      /* abaikan error rollback; error asli yang dilempar */
    }
    throw err;
  } finally {
    conn.release();
  }
}

export default { query, queryOne, withTransaction, getDbPool };
