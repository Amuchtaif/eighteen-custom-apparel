const mysql = require('mysql2/promise');

async function migrate() {
  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'amuchtaif',
    password: 'qurmutun',
    database: 'eighteen',
  });

  console.log('Applying missing schema to eighteen DB...');

  // 1. Add missing columns to orders
  const [cols] = await conn.query('DESCRIBE orders');
  const colNames = cols.map((c) => c.Field);

  if (!colNames.includes('lokasi_produksi')) {
    await conn.query("ALTER TABLE orders ADD COLUMN lokasi_produksi varchar(255) DEFAULT 'Kantor Produksi' AFTER catatan");
    console.log('+ Added column lokasi_produksi');
  }
  if (!colNames.includes('designer_id')) {
    await conn.query('ALTER TABLE orders ADD COLUMN designer_id bigint unsigned DEFAULT NULL AFTER lokasi_produksi');
    console.log('+ Added column designer_id');
  }
  if (!colNames.includes('operator_print_id')) {
    await conn.query('ALTER TABLE orders ADD COLUMN operator_print_id bigint unsigned DEFAULT NULL AFTER designer_id');
    console.log('+ Added column operator_print_id');
  }
  if (!colNames.includes('penjahit_id')) {
    await conn.query('ALTER TABLE orders ADD COLUMN penjahit_id bigint unsigned DEFAULT NULL AFTER operator_print_id');
    console.log('+ Added column penjahit_id');
  }
  if (!colNames.includes('qc_id')) {
    await conn.query('ALTER TABLE orders ADD COLUMN qc_id bigint unsigned DEFAULT NULL AFTER penjahit_id');
    console.log('+ Added column qc_id');
  }

  // 2. Create table production_progress
  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`production_progress\` (
      \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
      \`order_id\` bigint unsigned NOT NULL,
      \`print_status\` tinyint(1) NOT NULL DEFAULT '0',
      \`print_at\` timestamp NULL DEFAULT NULL,
      \`press_status\` tinyint(1) NOT NULL DEFAULT '0',
      \`press_at\` timestamp NULL DEFAULT NULL,
      \`pola_status\` tinyint(1) NOT NULL DEFAULT '0',
      \`pola_at\` timestamp NULL DEFAULT NULL,
      \`jahit_status\` tinyint(1) NOT NULL DEFAULT '0',
      \`jahit_at\` timestamp NULL DEFAULT NULL,
      \`finish_status\` tinyint(1) NOT NULL DEFAULT '0',
      \`finish_at\` timestamp NULL DEFAULT NULL,
      \`created_at\` timestamp NULL DEFAULT NULL,
      \`updated_at\` timestamp NULL DEFAULT NULL,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`production_progress_order_id_unique\` (\`order_id\`),
      KEY \`production_progress_order_id_foreign\` (\`order_id\`),
      CONSTRAINT \`production_progress_order_id_foreign\` FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('+ Created table production_progress');

  // 3. Create table production_progress_histories
  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`production_progress_histories\` (
      \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
      \`order_id\` bigint unsigned NOT NULL,
      \`user_id\` bigint unsigned DEFAULT NULL,
      \`stage\` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
      \`status\` tinyint(1) NOT NULL DEFAULT '0',
      \`notes\` text COLLATE utf8mb4_unicode_ci,
      \`created_at\` timestamp NULL DEFAULT NULL,
      \`updated_at\` timestamp NULL DEFAULT NULL,
      PRIMARY KEY (\`id\`),
      KEY \`production_progress_histories_order_id_foreign\` (\`order_id\`),
      KEY \`production_progress_histories_user_id_foreign\` (\`user_id\`),
      CONSTRAINT \`production_progress_histories_order_id_foreign\` FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`production_progress_histories_user_id_foreign\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('+ Created table production_progress_histories');

  // 4. Populate production_progress for existing orders
  const [existingOrders] = await conn.query('SELECT id, status_produksi FROM orders');
  for (const o of existingOrders) {
    const isPrint = ['Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'].includes(o.status_produksi);
    const isPress = ['Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'].includes(o.status_produksi);
    const isPola = ['Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'].includes(o.status_produksi);
    const isJahit = ['Jahit', 'Finish', 'Siap Kirim', 'Selesai'].includes(o.status_produksi);
    const isFinish = ['Finish', 'Siap Kirim', 'Selesai'].includes(o.status_produksi);

    await conn.query(
      `INSERT INTO production_progress (order_id, print_status, press_status, pola_status, jahit_status, finish_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE updated_at = NOW()`,
      [o.id, isPrint ? 1 : 0, isPress ? 1 : 0, isPola ? 1 : 0, isJahit ? 1 : 0, isFinish ? 1 : 0]
    );
  }
  console.log('+ Populated production_progress for existing orders');

  await conn.end();
  console.log('Migration completed successfully.');
}

migrate().catch(console.error);
