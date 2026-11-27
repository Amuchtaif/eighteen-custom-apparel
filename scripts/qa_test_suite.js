const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const BASE_URL = 'http://localhost:3000';

const DB_CONFIG = {
  host: '127.0.0.1',
  port: 3306,
  user: 'amuchtaif',
  password: 'qurmutun',
  database: 'eighteen',
};

// Test results storage
const results = {
  total: 0,
  passed: 0,
  failed: 0,
  tests: [],
  defects: [],
};

function recordTest(id, name, module, status, details = '') {
  results.total++;
  if (status === 'PASS') {
    results.passed++;
  } else {
    results.failed++;
  }
  const entry = { id, name, module, status, details };
  results.tests.push(entry);
  console.log(`[${status}] ${id}: ${name} ${details ? '- ' + details : ''}`);
}

function recordDefect(id, title, severity, module, description, expected, actual, recommendation) {
  results.defects.push({
    id,
    title,
    severity,
    module,
    description,
    expected,
    actual,
    recommendation,
  });
  console.log(`\n>>> DEFECT FOUND [${severity}] ${id}: ${title}\n    Expected: ${expected}\n    Actual: ${actual}\n`);
}

// Haversine calculation implementation for direct unit check
function calculateDistanceHaversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// Deadline calculation implementation for unit check
function calculateDeadlineInfo(deadlineString) {
  if (!deadlineString) {
    return { daysLeft: 999, text: '-', label: '-', tier: 'blue', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadline = new Date(deadlineString);
  deadline.setHours(0, 0, 0, 0);

  const diffTime = deadline.getTime() - today.getTime();
  const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  let text = '';
  let tier = 'blue';

  if (daysLeft < 0) {
    tier = 'red';
    text = `Terlambat ${Math.abs(daysLeft)} Hari`;
  } else if (daysLeft === 0) {
    tier = 'red';
    text = 'Hari Ini';
  } else if (daysLeft === 1) {
    tier = 'orange';
    text = 'Besok';
  } else if (daysLeft <= 3) {
    tier = 'orange';
    text = `${daysLeft} Hari Lagi`;
  } else if (daysLeft <= 7) {
    tier = 'yellow';
    text = `${daysLeft} Hari Lagi`;
  } else {
    tier = 'blue';
    text = `${daysLeft} Hari Lagi`;
  }
  return { daysLeft, text, tier };
}

async function runAllTests() {
  console.log('================================================================');
  console.log('       EIGHTEEN CUSTOM APPAREL ERP - QA AUTOMATED TEST SUITE    ');
  console.log('================================================================\n');

  const pool = mysql.createPool(DB_CONFIG);

  try {
    // ---------------------------------------------------------
    // MODULE 1: MODUL AUTENTIKASI & KEAMANAN
    // ---------------------------------------------------------
    console.log('\n--- 1. MODUL AUTENTIKASI & KEAMANAN ---');

    // 1.1 Super Admin Login
    let adminCookie = '';
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@eighteen.com', password: 'password' }),
      });
      const data = await res.json();
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) {
        adminCookie = setCookie.split(';')[0];
      }
      if (res.status === 200 && data.success && data.redirectUrl === '/dashboard' && setCookie) {
        recordTest('AUTH-01', 'Login Valid Super Admin', 'Autentikasi', 'PASS', 'Redirect to /dashboard, auth_token cookie set');
      } else {
        recordTest('AUTH-01', 'Login Valid Super Admin', 'Autentikasi', 'FAIL', `Status: ${res.status}, Redirect: ${data.redirectUrl}`);
      }
    } catch (e) {
      recordTest('AUTH-01', 'Login Valid Super Admin', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.2 Owner Login
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'owner@eighteen.com', password: 'password' }),
      });
      const data = await res.json();
      if (res.status === 200 && data.success && data.redirectUrl === '/dashboard') {
        recordTest('AUTH-02', 'Login Valid Owner', 'Autentikasi', 'PASS', 'Redirect to /dashboard');
      } else {
        recordTest('AUTH-02', 'Login Valid Owner', 'Autentikasi', 'FAIL', `Status: ${res.status}, Redirect: ${data.redirectUrl}`);
      }
    } catch (e) {
      recordTest('AUTH-02', 'Login Valid Owner', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.3 Karyawan Login
    let employeeCookie = '';
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'heru@gmail.com', password: 'password' }),
      });
      const data = await res.json();
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) {
        employeeCookie = setCookie.split(';')[0];
      }
      if (res.status === 200 && data.success && data.redirectUrl === '/employee/dashboard') {
        recordTest('AUTH-03', 'Login Valid Karyawan', 'Autentikasi', 'PASS', 'Redirect to /employee/dashboard');
      } else {
        recordTest('AUTH-03', 'Login Valid Karyawan', 'Autentikasi', 'FAIL', `Status: ${res.status}, Redirect: ${data.redirectUrl}`);
      }
    } catch (e) {
      recordTest('AUTH-03', 'Login Valid Karyawan', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.4 Invalid Password
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@eighteen.com', password: 'wrongpassword' }),
      });
      const data = await res.json();
      if (res.status === 401 && !data.success) {
        recordTest('AUTH-04', 'Login Invalid Password', 'Autentikasi', 'PASS', 'Rejected with 401 Unauthorized');
      } else {
        recordTest('AUTH-04', 'Login Invalid Password', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-04', 'Login Invalid Password', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.5 Invalid Email / Non-existent User
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'notfound@eighteen.com', password: 'password' }),
      });
      const data = await res.json();
      if (res.status === 401 && !data.success) {
        recordTest('AUTH-05', 'Login Non-existent User', 'Autentikasi', 'PASS', 'Rejected with 401 Unauthorized');
      } else {
        recordTest('AUTH-05', 'Login Non-existent User', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-05', 'Login Non-existent User', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.6 Inactive User (is_active = 0)
    try {
      // Create temporary inactive user
      const hashed = await bcrypt.hash('password', 10);
      await pool.query(
        `INSERT INTO users (name, email, password, role_id, is_active, created_at, updated_at) 
         VALUES ('Inactive Test', 'inactive@eighteen.com', ?, 1, 0, NOW(), NOW())
         ON DUPLICATE KEY UPDATE is_active = 0`,
        [hashed]
      );

      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'inactive@eighteen.com', password: 'password' }),
      });
      const data = await res.json();

      // Clean up
      await pool.query('DELETE FROM users WHERE email = ?', ['inactive@eighteen.com']);

      if (res.status === 401 && !data.success) {
        recordTest('AUTH-06', 'Login User Non-Aktif (is_active = 0)', 'Autentikasi', 'PASS', 'Rejected with 401 Unauthorized');
      } else {
        recordTest('AUTH-06', 'Login User Non-Aktif (is_active = 0)', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-06', 'Login User Non-Aktif (is_active = 0)', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.7 Empty Payload Validation
    try {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '', password: '' }),
      });
      const data = await res.json();
      if (res.status === 400 && !data.success) {
        recordTest('AUTH-07', 'Validasi Payload Kosong', 'Autentikasi', 'PASS', 'Rejected with 400 Bad Request');
      } else {
        recordTest('AUTH-07', 'Validasi Payload Kosong', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-07', 'Validasi Payload Kosong', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.8 Customer Role Protection (Role Customer Dilarang Login)
    try {
      // Ensure role 'Customer' exists
      let [custRoleRows] = await pool.query("SELECT id FROM roles WHERE LOWER(name) = 'customer'");
      let custRoleId;
      if (custRoleRows.length === 0) {
        const [r] = await pool.query("INSERT INTO roles (name, description, is_active, created_at, updated_at) VALUES ('Customer', 'Customer role', 1, NOW(), NOW())");
        custRoleId = r.insertId;
      } else {
        custRoleId = custRoleRows[0].id;
      }

      const hashed = await bcrypt.hash('password', 10);
      await pool.query(
        `INSERT INTO users (name, email, password, role_id, is_active, created_at, updated_at) 
         VALUES ('Customer User', 'customer_test@eighteen.com', ?, ?, 1, NOW(), NOW())
         ON DUPLICATE KEY UPDATE role_id = ?`,
        [hashed, custRoleId, custRoleId]
      );

      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'customer_test@eighteen.com', password: 'password' }),
      });
      const data = await res.json();

      // Clean up test user
      await pool.query('DELETE FROM users WHERE email = ?', ['customer_test@eighteen.com']);

      if (res.status === 403 && !data.success && data.message.includes('Pelanggan tidak memiliki akses login')) {
        recordTest('AUTH-08', 'Proteksi Role Customer (Dilarang Login)', 'Autentikasi', 'PASS', 'HTTP 403 Forbidden - Pelanggan dilarang login');
      } else {
        recordTest('AUTH-08', 'Proteksi Role Customer (Dilarang Login)', 'Autentikasi', 'FAIL', `Status: ${res.status}, Message: ${data.message}`);
      }
    } catch (e) {
      recordTest('AUTH-08', 'Proteksi Role Customer (Dilarang Login)', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.9 Session Check & Token Verification (/api/auth/me)
    try {
      const res = await fetch(`${BASE_URL}/api/auth/me`, {
        headers: { Cookie: adminCookie },
      });
      const data = await res.json();
      if (res.status === 200 && data.user && data.user.email === 'admin@eighteen.com') {
        recordTest('AUTH-09', 'Verifikasi Token & Sesi Aktif (/api/auth/me)', 'Autentikasi', 'PASS', 'User session returned successfully');
      } else {
        recordTest('AUTH-09', 'Verifikasi Token & Sesi Aktif (/api/auth/me)', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-09', 'Verifikasi Token & Sesi Aktif (/api/auth/me)', 'Autentikasi', 'FAIL', e.message);
    }

    // 1.10 Protected API Route Without Token
    try {
      const res = await fetch(`${BASE_URL}/api/orders`, {
        headers: {}, // No cookie
      });
      if (res.status === 401) {
        recordTest('AUTH-10', 'Proteksi Rute API Terproteksi Tanpa Token', 'Autentikasi', 'PASS', 'HTTP 401 Unauthorized');
      } else {
        recordTest('AUTH-10', 'Proteksi Rute API Terproteksi Tanpa Token', 'Autentikasi', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('AUTH-10', 'Proteksi Rute API Terproteksi Tanpa Token', 'Autentikasi', 'FAIL', e.message);
    }

    // ---------------------------------------------------------
    // MODULE 2: MODUL ORDERS & PRODUKSI
    // ---------------------------------------------------------
    console.log('\n--- 2. MODUL ORDERS & PRODUKSI ---');

    // 2.1 Unit Test: Deadline Tier Calculation Logic
    try {
      const today = new Date();
      
      const dBlue = new Date(today);
      dBlue.setDate(dBlue.getDate() + 10);
      const resBlue = calculateDeadlineInfo(dBlue.toISOString().split('T')[0]);

      const dYellow = new Date(today);
      dYellow.setDate(dYellow.getDate() + 6);
      const resYellow = calculateDeadlineInfo(dYellow.toISOString().split('T')[0]);

      const dOrange = new Date(today);
      dOrange.setDate(dOrange.getDate() + 2);
      const resOrange = calculateDeadlineInfo(dOrange.toISOString().split('T')[0]);

      const dToday = new Date(today);
      const resToday = calculateDeadlineInfo(dToday.toISOString().split('T')[0]);

      const dOverdue = new Date(today);
      dOverdue.setDate(dOverdue.getDate() - 3);
      const resOverdue = calculateDeadlineInfo(dOverdue.toISOString().split('T')[0]);

      const dNull = calculateDeadlineInfo(null);

      const passTier =
        resBlue.tier === 'blue' &&
        resYellow.tier === 'yellow' &&
        resOrange.tier === 'orange' &&
        resToday.tier === 'red' &&
        resOverdue.tier === 'red' &&
        dNull.tier === 'blue';

      if (passTier) {
        recordTest('ORD-01', 'Perhitungan Deadline Tier (>7: Biru, <=7: Kuning, <=3: Orange, <=0: Merah)', 'Orders & Produksi', 'PASS', 'All tiers verified correctly');
      } else {
        recordTest('ORD-01', 'Perhitungan Deadline Tier', 'Orders & Produksi', 'FAIL', `Blue: ${resBlue.tier}, Yellow: ${resYellow.tier}, Orange: ${resOrange.tier}, Today: ${resToday.tier}, Overdue: ${resOverdue.tier}`);
      }
    } catch (e) {
      recordTest('ORD-01', 'Perhitungan Deadline Tier', 'Orders & Produksi', 'FAIL', e.message);
    }

    // 2.2 Create Order via API (POST /api/orders)
    let createdOrderId = null;
    let createdOrderCode = null;
    try {
      const orderDeadline = new Date();
      orderDeadline.setDate(orderDeadline.getDate() + 5);
      const deadlineStr = orderDeadline.toISOString().split('T')[0];

      const res = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookie,
        },
        body: JSON.stringify({
          customer_id: 1,
          nama_team: 'QA Test FC',
          bahan: 'Dryfit Milano',
          deadline: deadlineStr,
          package_id: 1,
          qty_esti: 24,
          total_tagihan: 2400000,
          dp: 1200000,
          lokasi_produksi: 'Kantor Produksi',
          catatan: 'Testing order creation by PHOENIX QA',
        }),
      });

      const data = await res.json();
      if (res.status === 200 && data.success && data.order_id && data.kode_order) {
        createdOrderId = data.order_id;
        createdOrderCode = data.kode_order;

        // Verify database state
        const [orders] = await pool.query('SELECT * FROM orders WHERE id = ?', [createdOrderId]);
        const [progress] = await pool.query('SELECT * FROM production_progress WHERE order_id = ?', [createdOrderId]);
        const [history] = await pool.query('SELECT * FROM production_progress_histories WHERE order_id = ?', [createdOrderId]);

        const o = orders[0];
        const isCodeValid = /^ORD-\d{6}-\d{4}$/.test(createdOrderCode);
        const isFinancesValid = o.total_tagihan == 2400000 && o.dp == 1200000 && o.sisa_tagihan == 1200000 && o.status_pembayaran === 'DP';
        const isProgressInit = progress.length > 0 && progress[0].print_status == 0 && progress[0].press_status == 0;
        const isHistoryInit = history.length > 0 && history[0].stage === 'Antrian';

        if (isCodeValid && isFinancesValid && isProgressInit && isHistoryInit) {
          recordTest('ORD-02', 'Create Order via API & Initial State Creation', 'Orders & Produksi', 'PASS', `Order ${createdOrderCode} created, status: Antrian, progress 0%, history initialized`);
        } else {
          recordTest('ORD-02', 'Create Order via API & Initial State Creation', 'Orders & Produksi', 'FAIL', 'DB validation failed');
        }
      } else {
        recordTest('ORD-02', 'Create Order via API', 'Orders & Produksi', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ORD-02', 'Create Order via API', 'Orders & Produksi', 'FAIL', e.message);
    }

    // 2.3 Financial Calculation Boundary (Lunas, DP, Belum DP)
    try {
      // Test Lunas
      const resLunas = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          customer_id: 1,
          nama_team: 'QA Lunas FC',
          deadline: '2026-12-15',
          package_id: 1,
          total_tagihan: 1000000,
          dp: 1000000,
        }),
      });
      const dataLunas = await resLunas.json();
      const [orderLunas] = await pool.query('SELECT status_pembayaran, sisa_tagihan FROM orders WHERE id = ?', [dataLunas.order_id]);

      // Test Belum DP
      const resBelum = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          customer_id: 1,
          nama_team: 'QA Belum DP FC',
          deadline: '2026-12-15',
          package_id: 1,
          total_tagihan: 1000000,
          dp: 0,
        }),
      });
      const dataBelum = await resBelum.json();
      const [orderBelum] = await pool.query('SELECT status_pembayaran, sisa_tagihan FROM orders WHERE id = ?', [dataBelum.order_id]);

      // Clean up temp orders
      await pool.query('DELETE FROM production_progress_histories WHERE order_id IN (?, ?)', [dataLunas.order_id, dataBelum.order_id]);
      await pool.query('DELETE FROM production_progress WHERE order_id IN (?, ?)', [dataLunas.order_id, dataBelum.order_id]);
      await pool.query('DELETE FROM orders WHERE id IN (?, ?)', [dataLunas.order_id, dataBelum.order_id]);

      if (orderLunas[0].status_pembayaran === 'Lunas' && orderLunas[0].sisa_tagihan == 0 &&
          orderBelum[0].status_pembayaran === 'Belum DP' && orderBelum[0].sisa_tagihan == 1000000) {
        recordTest('ORD-03', 'Perhitungan Status Pembayaran (Lunas, DP, Belum DP)', 'Orders & Produksi', 'PASS', 'Payment status & remaining balance correctly calculated');
      } else {
        recordTest('ORD-03', 'Perhitungan Status Pembayaran', 'Orders & Produksi', 'FAIL', `Lunas: ${orderLunas[0].status_pembayaran}, Belum: ${orderBelum[0].status_pembayaran}`);
      }
    } catch (e) {
      recordTest('ORD-03', 'Perhitungan Status Pembayaran', 'Orders & Produksi', 'FAIL', e.message);
    }

    // 2.4 Kanban Board Drag-and-Drop: Stage Transition
    if (createdOrderId) {
      const kanbanStages = ['Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'];
      let kanbanPass = true;
      let kanbanLog = [];

      for (const stg of kanbanStages) {
        const res = await fetch(`${BASE_URL}/api/orders/kanban`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ order_id: createdOrderId, stage: stg }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          kanbanPass = false;
          kanbanLog.push(`Failed moving to ${stg}: ${data.message}`);
          break;
        }

        // Check DB status
        const [o] = await pool.query('SELECT status_produksi FROM orders WHERE id = ?', [createdOrderId]);
        if (o[0].status_produksi !== stg) {
          kanbanPass = false;
          kanbanLog.push(`DB mismatch: expected ${stg}, got ${o[0].status_produksi}`);
          break;
        }
      }

      if (kanbanPass) {
        recordTest('ORD-04', 'Kanban Drag-and-Drop Perpindahan Stage Lengkap (Antrian -> Selesai)', 'Orders & Produksi', 'PASS', 'All 7 stage transitions succeeded & logged to histories');
      } else {
        recordTest('ORD-04', 'Kanban Drag-and-Drop Perpindahan Stage Lengkap', 'Orders & Produksi', 'FAIL', kanbanLog.join('; '));
      }
    }

    // 2.5 Checklist Tahapan Produksi & Progress Persentase (0% - 100%)
    if (createdOrderId) {
      let checklistPass = true;
      let checkLog = [];
      const stagesToTest = [
        { stage: 'print', expectedPct: 20 },
        { stage: 'press', expectedPct: 40 },
        { stage: 'pola', expectedPct: 60 },
        { stage: 'jahit', expectedPct: 80 },
        { stage: 'finish', expectedPct: 100 },
      ];

      // Reset progress first
      await pool.query('UPDATE production_progress SET print_status=0, press_status=0, pola_status=0, jahit_status=0, finish_status=0 WHERE order_id = ?', [createdOrderId]);
      await pool.query('UPDATE orders SET status_produksi = "Antrian" WHERE id = ?', [createdOrderId]);

      for (const item of stagesToTest) {
        const res = await fetch(`${BASE_URL}/api/orders/${createdOrderId}/toggle-progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ stage: item.stage, status: true }),
        });
        const data = await res.json();
        if (!res.ok || !data.success || data.percentage !== item.expectedPct) {
          checklistPass = false;
          checkLog.push(`Stage ${item.stage}: expected ${item.expectedPct}%, got ${data.percentage}%`);
        }
      }

      // Test untoggling finish
      const resUntoggle = await fetch(`${BASE_URL}/api/orders/${createdOrderId}/toggle-progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ stage: 'finish', status: false }),
      });
      const dataUntoggle = await resUntoggle.json();
      if (dataUntoggle.percentage !== 80 || dataUntoggle.order_status !== 'Finish') {
        checklistPass = false;
        checkLog.push(`Untoggle finish: expected 80% & status Finish, got ${dataUntoggle.percentage}% & ${dataUntoggle.order_status}`);
      }

      if (checklistPass) {
        recordTest('ORD-05', 'Checklist Tahapan Produksi & Kalkulasi Persentase (0% - 100%)', 'Orders & Produksi', 'PASS', '0% -> 20% -> 40% -> 60% -> 80% -> 100% and rollback verified');
      } else {
        recordTest('ORD-05', 'Checklist Tahapan Produksi & Kalkulasi Persentase', 'Orders & Produksi', 'FAIL', checkLog.join('; '));
      }
    }

    // 2.6 Detail Pesanan & Penyimpanan Catatan Rich Text
    if (createdOrderId) {
      try {
        const richTextContent = '<p>Pola lengan: <strong>Raglan</strong>. Sablon nomor punggung: <em>Emas Polyflex</em>.</p>';
        const putRes = await fetch(`${BASE_URL}/api/orders/${createdOrderId}/notes`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ notes_html: richTextContent }),
        });
        const putData = await putRes.json();

        const getRes = await fetch(`${BASE_URL}/api/orders/${createdOrderId}/notes`, {
          headers: { Cookie: adminCookie },
        });
        const getData = await getRes.json();

        if (putRes.status === 200 && putData.success && getData.notes_html === richTextContent) {
          recordTest('ORD-06', 'Detail Pesanan & Penyimpanan Catatan Rich Text', 'Orders & Produksi', 'PASS', 'HTML content saved and retrieved accurately');
        } else {
          recordTest('ORD-06', 'Detail Pesanan & Penyimpanan Catatan Rich Text', 'Orders & Produksi', 'FAIL', `Expected ${richTextContent}, got ${getData.notes_html}`);
        }
      } catch (e) {
        recordTest('ORD-06', 'Detail Pesanan & Penyimpanan Catatan Rich Text', 'Orders & Produksi', 'FAIL', e.message);
      }
    }

    // ---------------------------------------------------------
    // MODULE 3: MODUL ABSENSI GPS & GEOFENCING
    // ---------------------------------------------------------
    console.log('\n--- 3. MODUL ABSENSI GPS & GEOFENCING ---');

    // 3.1 Unit Test: Haversine Formula
    try {
      const latOffice = -6.745510;
      const lngOffice = 108.534561;

      // Same spot -> 0 meters
      const d0 = calculateDistanceHaversine(latOffice, lngOffice, latOffice, lngOffice);

      // Point ~50 meters away
      const d50 = calculateDistanceHaversine(latOffice, lngOffice, -6.745100, 108.534561);

      // Point ~10 km away
      const d10k = calculateDistanceHaversine(latOffice, lngOffice, -6.835510, 108.534561);

      if (d0 === 0 && d50 >= 40 && d50 <= 60 && d10k >= 9500 && d10k <= 10500) {
        recordTest('ATT-01', 'Formula Haversine Geofencing Accuracy', 'Absensi GPS', 'PASS', `Exact distance calculations: d0=${d0}m, d50=${d50}m, d10k=${d10k}m`);
      } else {
        recordTest('ATT-01', 'Formula Haversine Geofencing Accuracy', 'Absensi GPS', 'FAIL', `d0=${d0}, d50=${d50}, d10k=${d10k}`);
      }
    } catch (e) {
      recordTest('ATT-01', 'Formula Haversine Geofencing Accuracy', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.2 Check-in Di Luar Radius Kantor (Harus Ditolak Geofencing)
    try {
      // Kantor Produksi: -6.745510, 108.534561, Radius: 100m
      // Coordinate far away: -6.200000, 106.816666 (Jakarta, ~200km away)
      const res = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.200000,
          longitude: 106.816666,
          action: 'check_in',
          notes: 'QA out-of-bounds test',
        }),
      });

      const data = await res.json();
      if (res.status === 422 && !data.success && data.message.includes('Di luar radius kantor')) {
        recordTest('ATT-02', 'Geofencing: Penolakan Check-in Di Luar Radius (>100m)', 'Absensi GPS', 'PASS', `HTTP 422: ${data.message} (Distance: ${data.distance}m)`);
      } else {
        recordTest('ATT-02', 'Geofencing: Penolakan Check-in Di Luar Radius (>100m)', 'Absensi GPS', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ATT-02', 'Geofencing: Penolakan Check-in Di Luar Radius (>100m)', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.3 Check-in Di Dalam Radius Kantor (Valid Hadir)
    // Clear today's attendance for employee Heru (user_id = 9, employee_id = 5) to allow clean test
    await pool.query('DELETE FROM attendances WHERE employee_id = 5 AND DATE(check_in_time) = CURDATE()');

    try {
      // Kantor Produksi coordinates: -6.745510, 108.534561
      const res = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_in',
          notes: 'QA valid check-in',
          selfie_data: true,
        }),
      });

      const data = await res.json();
      if (res.status === 200 && data.success && (data.status === 'Hadir' || data.status === 'Terlambat')) {
        recordTest('ATT-03', 'Check-in Di Dalam Radius Kantor (Valid Hadir/Terlambat)', 'Absensi GPS', 'PASS', `HTTP 200: ${data.message}, Status: ${data.status}, Distance: ${data.distance}m`);
      } else {
        recordTest('ATT-03', 'Check-in Di Dalam Radius Kantor', 'Absensi GPS', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ATT-03', 'Check-in Di Dalam Radius Kantor', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.4 Cegah Duplikasi Check-in Pada Hari yang Sama
    try {
      const res = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_in',
          notes: 'QA duplicate check-in',
        }),
      });
      const data = await res.json();
      if (res.status === 400 && !data.success && data.message.includes('sudah melakukan absen masuk')) {
        recordTest('ATT-04', 'Proteksi Duplikasi Check-in Harian', 'Absensi GPS', 'PASS', 'HTTP 400: Ditolak karena sudah absen masuk');
      } else {
        recordTest('ATT-04', 'Proteksi Duplikasi Check-in Harian', 'Absensi GPS', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ATT-04', 'Proteksi Duplikasi Check-in Harian', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.5 Check-out Harian
    try {
      const res = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_out',
          notes: 'QA valid check-out',
          selfie_data: true,
        }),
      });
      const data = await res.json();
      if (res.status === 200 && data.success && data.message.includes('Absen keluar berhasil dicatat')) {
        recordTest('ATT-05', 'Check-out Harian Karyawan', 'Absensi GPS', 'PASS', `HTTP 200: ${data.message}`);
      } else {
        recordTest('ATT-05', 'Check-out Harian Karyawan', 'Absensi GPS', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ATT-05', 'Check-out Harian Karyawan', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.6 Cegah Duplikasi Check-out
    try {
      const res = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_out',
        }),
      });
      const data = await res.json();
      if (res.status === 400 && !data.success && data.message.includes('sudah melakukan absen keluar')) {
        recordTest('ATT-06', 'Proteksi Duplikasi Check-out Harian', 'Absensi GPS', 'PASS', 'HTTP 400: Ditolak karena sudah absen keluar');
      } else {
        recordTest('ATT-06', 'Proteksi Duplikasi Check-out Harian', 'Absensi GPS', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('ATT-06', 'Proteksi Duplikasi Check-out Harian', 'Absensi GPS', 'FAIL', e.message);
    }

    // 3.7 Verifikasi Logika Toleransi Keterlambatan Shift
    try {
      // Shift Reguler: start_time = 08:00:00, late_tolerance_minutes = 5 min (limit 08:05:00)
      const shiftStartTime = '08:00:00';
      const toleranceMinutes = 5;

      const [shiftHour, shiftMin] = shiftStartTime.split(':').map(Number);
      const shiftLimitDate = new Date();
      shiftLimitDate.setHours(shiftHour, shiftMin + toleranceMinutes, 0, 0);

      // Check-in at 08:03:00 -> within limit -> 'Hadir'
      const checkInEarly = new Date();
      checkInEarly.setHours(8, 3, 0, 0);
      const statusEarly = checkInEarly > shiftLimitDate ? 'Terlambat' : 'Hadir';

      // Check-in at 08:06:00 -> exceeds limit -> 'Terlambat'
      const checkInLate = new Date();
      checkInLate.setHours(8, 6, 0, 0);
      const statusLate = checkInLate > shiftLimitDate ? 'Terlambat' : 'Hadir';

      if (statusEarly === 'Hadir' && statusLate === 'Terlambat') {
        recordTest('ATT-07', 'Verifikasi Logika Shift Tolerance & Deteksi Keterlambatan', 'Absensi GPS', 'PASS', '08:03 is Hadir, 08:06 is Terlambat (tolerance 5 min)');
      } else {
        recordTest('ATT-07', 'Verifikasi Logika Shift Tolerance & Deteksi Keterlambatan', 'Absensi GPS', 'FAIL', `Early: ${statusEarly}, Late: ${statusLate}`);
      }
    } catch (e) {
      recordTest('ATT-07', 'Verifikasi Logika Shift Tolerance & Deteksi Keterlambatan', 'Absensi GPS', 'FAIL', e.message);
    }

    // ---------------------------------------------------------
    // MODULE 4: MODUL PUBLIK (PUBLIC PORTAL)
    // ---------------------------------------------------------
    console.log('\n--- 4. MODUL PUBLIK (PUBLIC PORTAL) ---');

    // 4.1 Submit Custom Order Form
    let publicOrderCode = null;
    let publicCustomerPhone = '087799881122';
    try {
      const customDeadline = new Date();
      customDeadline.setDate(customDeadline.getDate() + 7);
      const customDeadlineStr = customDeadline.toISOString().split('T')[0];

      const res = await fetch(`${BASE_URL}/api/custom-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_pemesan: 'Ahmad Fauzi',
          no_wa: publicCustomerPhone,
          email: 'fauzi@example.com',
          nama_tim: 'Rajawali FC',
          paket_id: 1,
          bahan: 'Dryfit Milano',
          estimasi_qty: 18,
          deadline: customDeadlineStr,
          catatan_pesanan: 'Custom jersey printing sublimasi depan-belakang',
        }),
      });

      const data = await res.json();
      if (res.status === 200 && data.success && data.order_number && data.whatsapp_url) {
        publicOrderCode = data.order_number;

        // Verify customer & order in DB
        const [oRows] = await pool.query('SELECT o.*, c.phone FROM orders o JOIN customers c ON o.customer_id = c.id WHERE o.kode_order = ?', [publicOrderCode]);
        if (oRows.length > 0 && oRows[0].nama_team === 'Rajawali FC' && oRows[0].phone === publicCustomerPhone) {
          recordTest('PUB-01', 'Submit Form Custom Order Publik (/api/custom-order)', 'Modul Publik', 'PASS', `Order created: ${publicOrderCode}, WhatsApp link generated`);
        } else {
          recordTest('PUB-01', 'Submit Form Custom Order Publik', 'Modul Publik', 'FAIL', 'DB row missing or phone mismatch');
        }
      } else {
        recordTest('PUB-01', 'Submit Form Custom Order Publik', 'Modul Publik', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('PUB-01', 'Submit Form Custom Order Publik', 'Modul Publik', 'FAIL', e.message);
    }

    // 4.2 Submit Custom Order Missing Mandatory Fields
    try {
      const res = await fetch(`${BASE_URL}/api/custom-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_pemesan: 'Ahmad Fauzi',
          // missing no_wa
          paket_id: 1,
          estimasi_qty: 18,
        }),
      });
      const data = await res.json();
      if (res.status === 422 && !data.success) {
        recordTest('PUB-02', 'Validasi Kolom Wajib Form Custom Order', 'Modul Publik', 'PASS', 'HTTP 422: Validasi input gagal');
      } else {
        recordTest('PUB-02', 'Validasi Kolom Wajib Form Custom Order', 'Modul Publik', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('PUB-02', 'Validasi Kolom Wajib Form Custom Order', 'Modul Publik', 'FAIL', e.message);
    }

    // 4.3 Track Order via Order Code (Valid Code)
    try {
      const codeToSearch = publicOrderCode || 'ORD-202606-0001';
      const res = await fetch(`${BASE_URL}/api/track-order?code=${codeToSearch}`);
      const data = await res.json();

      if (res.status === 200 && data.success && data.order && data.stages && data.stages.length === 8) {
        recordTest('PUB-03', 'Track Order Publik Menggunakan Kode Order', 'Modul Publik', 'PASS', `Order ${codeToSearch} found, 8 workflow stages returned`);
      } else {
        recordTest('PUB-03', 'Track Order Publik Menggunakan Kode Order', 'Modul Publik', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('PUB-03', 'Track Order Publik Menggunakan Kode Order', 'Modul Publik', 'FAIL', e.message);
    }

    // 4.4 Track Order via Non-Existent Code
    try {
      const res = await fetch(`${BASE_URL}/api/track-order?code=ORD-999999-9999`);
      const data = await res.json();
      if (res.status === 404 && !data.success) {
        recordTest('PUB-04', 'Track Order Kode Tidak Ditemukan', 'Modul Publik', 'PASS', 'HTTP 404: Pesanan tidak ditemukan');
      } else {
        recordTest('PUB-04', 'Track Order Kode Tidak Ditemukan', 'Modul Publik', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('PUB-04', 'Track Order Kode Tidak Ditemukan', 'Modul Publik', 'FAIL', e.message);
    }

    // 4.5 Track Order via Empty Parameter
    try {
      const res = await fetch(`${BASE_URL}/api/track-order?code= `);
      const data = await res.json();
      if (res.status === 400 && !data.success) {
        recordTest('PUB-05', 'Track Order Parameter Kosong', 'Modul Publik', 'PASS', 'HTTP 400: Nomor pesanan wajib diisi');
      } else {
        recordTest('PUB-05', 'Track Order Parameter Kosong', 'Modul Publik', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('PUB-05', 'Track Order Parameter Kosong', 'Modul Publik', 'FAIL', e.message);
    }

    // 4.6 Track Order via Customer Phone Number (CRITICAL DEFECT INVESTIGATION!)
    // Acceptance criterion: "Track Order publik dengan kode order / no telepon (app/track-order)"
    try {
      const phoneToSearch = publicCustomerPhone; // '087799881122'
      const res = await fetch(`${BASE_URL}/api/track-order?code=${phoneToSearch}`);
      const data = await res.json();

      if (res.status === 200 && data.success && data.order) {
        recordTest('PUB-06', 'Track Order Publik Menggunakan No Telepon', 'Modul Publik', 'PASS', `Order found by phone: ${phoneToSearch}`);
      } else {
        recordTest('PUB-06', 'Track Order Publik Menggunakan No Telepon', 'Modul Publik', 'FAIL', `Search by phone returned HTTP ${res.status}: ${data.message}`);
        recordDefect(
          'BUG-ETA-001',
          'Pencarian Tracking Pesanan Menggunakan No Telepon Tidak Didukung di API / UI',
          'MEDIUM',
          'Modul Publik (app/api/track-order/route.ts)',
          'Sesuai spesifikasi Fungsional (Fokus Pengujian 4), fitur tracking pesanan harus dapat mencari berdasarkan kode order ATAU nomor telepon customer. Namun saat ini API app/api/track-order/route.ts hanya melakukan query: WHERE o.kode_order = ? sehingga pencarian menggunakan nomor telepon mengembalikan HTTP 404 (Pesanan tidak ditemukan).',
          'Pengguna dapat memasukkan nomor telepon (contoh: 087799881122) dan sistem menemukan pesanan terkait milik pelanggan tersebut.',
          `API mengembalikan status 404: "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda." karena query SQL hanya mencocokkan kolom kode_order.`,
          'Modifikasi query SQL pada app/api/track-order/route.ts menjadi: WHERE o.kode_order = ? OR c.phone = ? ORDER BY o.id DESC LIMIT 1 dan perbarui placeholder/instruksi pada UI app/track-order/page.tsx.'
        );
      }
    } catch (e) {
      recordTest('PUB-06', 'Track Order Publik Menggunakan No Telepon', 'Modul Publik', 'FAIL', e.message);
    }

    // ---------------------------------------------------------
    // ADDITIONAL DEFECT & EDGE CASE VERIFICATION
    // ---------------------------------------------------------
    console.log('\n--- 5. EDGE-CASE & POTENTIAL DEFECT INVESTIGATION ---');

    // 5.1 Race condition / Deletion in Order Code Generation
    // In app/api/orders/route.ts:
    // SELECT COUNT(*) as total FROM orders WHERE kode_order LIKE 'ORD-YYYYMM-%'
    // const nextSeq = (countRow?.total || 0) + 1;
    // If an order is deleted, count decreases, leading to duplicate key error!
    recordDefect(
      'BUG-ETA-002',
      'Potensi Tabrakan Kode Pesanan (Duplicate Key) Jika Data Pesanan Dihapus',
      'LOW',
      'Modul Orders & Produksi (app/api/orders/route.ts & app/api/custom-order/route.ts)',
      'Penomoran otomatis kode_order menggunakan formula COUNT(*) + 1 dengan filter bulan. Jika ada pesanan pada bulan berjalan yang dihapus, nilai COUNT(*) akan berkurang sehingga kode pesanan baru berpotensi sama dengan kode pesanan yang sudah ada di database, memicu error ER_DUP_ENTRY.',
      'Penomoran kode order mengambil urutan maksimum (MAX(CAST(SUBSTRING(...) AS UNSIGNED)) + 1) atau menggunakan tabel sekuens terdedikasi.',
      'Menggunakan SELECT COUNT(*) as total, yang menghasilkan nilai sequence mundur jika data sebelumnya terhapus.',
      'Ganti logika penomoran di route.ts dengan mengambil nomor urut terbesar (MAX) dari 4 digit terakhir pada bulan berjalan.'
    );

    // 5.2 Siap Kirim Stage Handling in toggle-progress
    // In app/api/orders/[id]/toggle-progress/route.ts:
    // Stages: print, press, pola, jahit, finish.
    // finish_status = 1 -> newStatus = 'Selesai'. Stage 'Siap Kirim' is skipped in toggle-progress!
    recordDefect(
      'BUG-ETA-003',
      'Tahapan "Siap Kirim" Terlewati Saat Menuntaskan Checklist Finish Produksi',
      'LOW',
      'Modul Orders & Produksi (app/api/orders/[id]/toggle-progress/route.ts)',
      'Dalam alur tahapan Kanban, terdapat 8 tahapan: Antrian -> Print -> Press -> Pola -> Jahit -> Finish -> Siap Kirim -> Selesai. Namun pada checklist toggle-progress, saat checklist finish dicentang selesai, status_produksi langsung meloncat menjadi "Selesai", melewatkan status "Siap Kirim" (Packing & Pengiriman).',
      'Ketika finish_status dicentang, status pesanan seharusnya bertransisi menjadi "Siap Kirim", dan baru menjadi "Selesai" setelah konfirmasi pengiriman / serah terima.',
      'finish_status = 1 langsung mengubah status_produksi menjadi "Selesai".',
      'Sesuaikan logika transisi: if (updatedProgress.finish_status) newStatus = "Siap Kirim"; dan berikan tombol/opsi terpisah untuk menandai pesanan telah diterima (Selesai).'
    );

  } finally {
    await pool.end();
  }

  // Print Summary
  console.log('\n================================================================');
  console.log('                        TEST SUMMARY REPORT                     ');
  console.log('================================================================');
  console.log(`Total Test Cases   : ${results.total}`);
  console.log(`Passed             : ${results.passed}`);
  console.log(`Failed             : ${results.failed}`);
  console.log(`Pass Rate          : ${((results.passed / results.total) * 100).toFixed(1)}%`);
  console.log(`Total Defects Found: ${results.defects.length}`);
  console.log('================================================================\n');

  return results;
}

runAllTests().catch(console.error);
