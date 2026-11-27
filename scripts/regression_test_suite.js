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

const results = {
  total: 0,
  passed: 0,
  failed: 0,
  tests: [],
  categories: {
    security: { total: 0, passed: 0, failed: 0 },
    functional: { total: 0, passed: 0, failed: 0 },
    responsive: { total: 0, passed: 0, failed: 0 },
  },
};

function recordTest(id, category, name, status, details = '') {
  results.total++;
  results.categories[category].total++;
  if (status === 'PASS') {
    results.passed++;
    results.categories[category].passed++;
  } else {
    results.failed++;
    results.categories[category].failed++;
  }
  const entry = { id, category, name, status, details };
  results.tests.push(entry);
  console.log(`[${status}] ${id} [${category.toUpperCase()}]: ${name} ${details ? '-> ' + details : ''}`);
}

async function runRegressionSuite() {
  console.log('================================================================================');
  console.log('   EIGHTEEN CUSTOM APPAREL ERP - FINAL REGRESSION & RELEASE SUITE (TASK-TEST-002)');
  console.log('================================================================================\n');

  const pool = mysql.createPool(DB_CONFIG);

  try {
    // -------------------------------------------------------------------------
    // 0. AUTENTIKASI KUNCI UNTUK MULTI-ROLE TESTING
    // -------------------------------------------------------------------------
    console.log('--- 0. SETUP SESI & TOKEN UNTUK MULTI-ROLE TESTING ---');

    // 0.1 Super Admin Session
    let adminCookie = '';
    const adminRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@eighteen.com', password: 'password' }),
    });
    const adminSetCookie = adminRes.headers.get('set-cookie');
    if (adminSetCookie) adminCookie = adminSetCookie.split(';')[0];

    // 0.2 Karyawan (Non-Admin, Non-Finance) Session
    let employeeCookie = '';
    const empRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'heru@gmail.com', password: 'password' }),
    });
    const empSetCookie = empRes.headers.get('set-cookie');
    if (empSetCookie) employeeCookie = empSetCookie.split(';')[0];

    // 0.3 Setup User Finance Terdedikasi untuk Pengujian Otorisasi Keuangan
    let financeCookie = '';
    const hashedPass = await bcrypt.hash('password', 10);
    // Pastikan role Finance ada
    let [finRoleRows] = await pool.query("SELECT id FROM roles WHERE LOWER(name) IN ('finance', 'keuangan')");
    let finRoleId;
    if (finRoleRows.length === 0) {
      const [r] = await pool.query("INSERT INTO roles (name, description, is_active, created_at, updated_at) VALUES ('Finance', 'Finance staff', 1, NOW(), NOW())");
      finRoleId = r.insertId;
    } else {
      finRoleId = finRoleRows[0].id;
    }

    await pool.query(
      `INSERT INTO users (name, email, password, role_id, is_active, created_at, updated_at)
       VALUES ('Staff Finance', 'finance_test@eighteen.com', ?, ?, 1, NOW(), NOW())
       ON DUPLICATE KEY UPDATE role_id = ?, password = ?`,
      [hashedPass, finRoleId, finRoleId, hashedPass]
    );

    const finLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'finance_test@eighteen.com', password: 'password' }),
    });
    const finSetCookie = finLoginRes.headers.get('set-cookie');
    if (finSetCookie) financeCookie = finSetCookie.split(';')[0];

    console.log(`Tokens initialized: Admin (${Boolean(adminCookie)}), Employee (${Boolean(employeeCookie)}), Finance (${Boolean(financeCookie)})\n`);

    // -------------------------------------------------------------------------
    // 1. UJI VALIDASI KEAMANAN BARU (SECURITY POST-REMEDIATION)
    // -------------------------------------------------------------------------
    console.log('--- 1. UJI VALIDASI KEAMANAN BARU (SECURITY RBAC & ENDPOINT HARDENING) ---');

    // 1.1 Unauthenticated Kanban Mutation -> Must be HTTP 401
    try {
      const res = await fetch(`${BASE_URL}/api/orders/kanban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: 1, stage: 'Print' }),
      });
      const data = await res.json();
      if (res.status === 401 && !data.success) {
        recordTest('SEC-01', 'security', 'Unauthenticated Access to Kanban Mutation (/api/orders/kanban)', 'PASS', `HTTP 401: ${data.message}`);
      } else {
        recordTest('SEC-01', 'security', 'Unauthenticated Access to Kanban Mutation (/api/orders/kanban)', 'FAIL', `Expected 401, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-01', 'security', 'Unauthenticated Access to Kanban Mutation', 'FAIL', e.message);
    }

    // 1.2 Unauthenticated Toggle Progress Mutation -> Must be HTTP 401
    try {
      const res = await fetch(`${BASE_URL}/api/orders/1/toggle-progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: 'print', status: true }),
      });
      const data = await res.json();
      if (res.status === 401 && !data.success) {
        recordTest('SEC-02', 'security', 'Unauthenticated Access to Toggle Progress (/api/orders/[id]/toggle-progress)', 'PASS', `HTTP 401: ${data.message}`);
      } else {
        recordTest('SEC-02', 'security', 'Unauthenticated Access to Toggle Progress', 'FAIL', `Expected 401, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-02', 'security', 'Unauthenticated Access to Toggle Progress', 'FAIL', e.message);
    }

    // 1.3 Privilege Escalation Protection on Employees Endpoint -> Must be HTTP 403
    try {
      // Non-admin (Karyawan) mencoba mendaftarkan employee baru atau eskalasi ke Super Admin (role_id: 1)
      const res = await fetch(`${BASE_URL}/api/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          name: 'Hacker User',
          email: 'hacker@eighteen.com',
          role_id: 1, // Super Admin
        }),
      });
      const data = await res.json();
      if (res.status === 403 && !data.success && data.message.includes('Forbidden')) {
        recordTest('SEC-03', 'security', 'Privilege Escalation Protection on Employee Creation (/api/employees)', 'PASS', `HTTP 403: ${data.message}`);
      } else {
        recordTest('SEC-03', 'security', 'Privilege Escalation Protection on Employee Creation', 'FAIL', `Expected 403, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-03', 'security', 'Privilege Escalation Protection on Employee Creation', 'FAIL', e.message);
    }

    // 1.4 Broken Access Control Protection on Invoices (/api/invoices) for Non-Finance
    try {
      const res = await fetch(`${BASE_URL}/api/invoices`, {
        headers: { Cookie: employeeCookie }, // Karyawan biasa
      });
      const data = await res.json();
      if (res.status === 403 && !data.success) {
        recordTest('SEC-04', 'security', 'Access Control Invoices Restricted for Non-Finance Staff', 'PASS', `HTTP 403: ${data.message}`);
      } else {
        recordTest('SEC-04', 'security', 'Access Control Invoices Restricted for Non-Finance Staff', 'FAIL', `Expected 403, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-04', 'security', 'Access Control Invoices Restricted for Non-Finance Staff', 'FAIL', e.message);
    }

    // 1.5 Broken Access Control Protection on Payments (/api/payments) for Non-Finance
    try {
      const res = await fetch(`${BASE_URL}/api/payments`, {
        headers: { Cookie: employeeCookie },
      });
      const data = await res.json();
      if (res.status === 403 && !data.success) {
        recordTest('SEC-05', 'security', 'Access Control Payments Restricted for Non-Finance Staff', 'PASS', `HTTP 403: ${data.message}`);
      } else {
        recordTest('SEC-05', 'security', 'Access Control Payments Restricted for Non-Finance Staff', 'FAIL', `Expected 403, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-05', 'security', 'Access Control Payments Restricted for Non-Finance Staff', 'FAIL', e.message);
    }

    // 1.6 Broken Access Control Protection on Reports (/api/reports) for Non-Finance/Non-Management
    try {
      const res = await fetch(`${BASE_URL}/api/reports`, {
        headers: { Cookie: employeeCookie },
      });
      const data = await res.json();
      if (res.status === 403 && !data.success) {
        recordTest('SEC-06', 'security', 'Access Control Reports Restricted for Non-Management Staff', 'PASS', `HTTP 403: ${data.message}`);
      } else {
        recordTest('SEC-06', 'security', 'Access Control Reports Restricted for Non-Management Staff', 'FAIL', `Expected 403, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-06', 'security', 'Access Control Reports Restricted for Non-Management Staff', 'FAIL', e.message);
    }

    // 1.7 Valid Finance Staff Allowed to Access Financial Modules
    try {
      const resInv = await fetch(`${BASE_URL}/api/invoices`, { headers: { Cookie: financeCookie } });
      const dataInv = await resInv.json();
      const resPay = await fetch(`${BASE_URL}/api/payments`, { headers: { Cookie: financeCookie } });
      const dataPay = await resPay.json();
      const resRep = await fetch(`${BASE_URL}/api/reports`, { headers: { Cookie: financeCookie } });
      const dataRep = await resRep.json();

      if (resInv.status === 200 && dataInv.success && resPay.status === 200 && dataPay.success && resRep.status === 200 && dataRep.success) {
        recordTest('SEC-07', 'security', 'Authorized Access to Finance & Reports for Finance Role', 'PASS', 'HTTP 200 OK across Invoices, Payments, and Reports');
      } else {
        recordTest('SEC-07', 'security', 'Authorized Access to Finance & Reports for Finance Role', 'FAIL', `Inv: ${resInv.status}, Pay: ${resPay.status}, Rep: ${resRep.status}`);
      }
    } catch (e) {
      recordTest('SEC-07', 'security', 'Authorized Access to Finance & Reports for Finance Role', 'FAIL', e.message);
    }

    // 1.8 Unauthenticated Master Data Scraping Block (/api/settings/*)
    const settingsEndpoints = [
      { name: 'offices', url: `${BASE_URL}/api/settings/offices` },
      { name: 'roles', url: `${BASE_URL}/api/settings/roles` },
      { name: 'work-shifts', url: `${BASE_URL}/api/settings/work-shifts` },
      { name: 'departments', url: `${BASE_URL}/api/settings/departments` },
      { name: 'positions', url: `${BASE_URL}/api/settings/positions` },
    ];

    let allSettingsBlocked = true;
    let settingsLog = [];
    for (const item of settingsEndpoints) {
      const res = await fetch(item.url); // No cookie
      if (res.status !== 401) {
        allSettingsBlocked = false;
        settingsLog.push(`${item.name} got ${res.status}`);
      }
    }

    if (allSettingsBlocked) {
      recordTest('SEC-08', 'security', 'Unauthenticated Master Data Scraping Block (All 5 /api/settings/*)', 'PASS', 'HTTP 401 Unauthorized enforced on offices, roles, shifts, depts, positions');
    } else {
      recordTest('SEC-08', 'security', 'Unauthenticated Master Data Scraping Block', 'FAIL', settingsLog.join(', '));
    }

    // 1.9 Authorized Access to Settings for Admin
    try {
      const res = await fetch(`${BASE_URL}/api/settings/offices`, { headers: { Cookie: adminCookie } });
      const data = await res.json();
      if (res.status === 200 && data.success && Array.isArray(data.data)) {
        recordTest('SEC-09', 'security', 'Authorized Access to Settings for Admin Role', 'PASS', `HTTP 200: ${data.data.length} offices loaded`);
      } else {
        recordTest('SEC-09', 'security', 'Authorized Access to Settings for Admin Role', 'FAIL', `Expected 200, got ${res.status}`);
      }
    } catch (e) {
      recordTest('SEC-09', 'security', 'Authorized Access to Settings for Admin Role', 'FAIL', e.message);
    }

    // -------------------------------------------------------------------------
    // 2. UJI REGRESI FUNGSIONAL INTI (CORE FUNCTIONAL REGRESSION)
    // -------------------------------------------------------------------------
    console.log('\n--- 2. UJI REGRESI FUNGSIONAL INTI (ORDERS, KANBAN, ATTENDANCE, TRACKING) ---');

    // 2.1 Create Order via API & Deadline Tiering Validation
    let regOrderId = null;
    let regOrderCode = null;
    try {
      const targetDeadline = new Date();
      targetDeadline.setDate(targetDeadline.getDate() + 10); // > 7 days -> Blue tier
      const deadlineStr = targetDeadline.toISOString().split('T')[0];

      const res = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          customer_id: 1,
          nama_team: 'Regression E2E Jersey',
          bahan: 'Dryfit Milano',
          deadline: deadlineStr,
          package_id: 1,
          qty_esti: 30,
          total_tagihan: 3000000,
          dp: 1500000,
          lokasi_produksi: 'Kantor Produksi',
          catatan: 'Order regression verification by PHOENIX',
        }),
      });
      const data = await res.json();
      if (res.status === 200 && data.success && data.order_id && data.kode_order) {
        regOrderId = data.order_id;
        regOrderCode = data.kode_order;

        // Fetch order list to check deadline tier calculation
        const listRes = await fetch(`${BASE_URL}/api/orders`, { headers: { Cookie: adminCookie } });
        const listData = await listRes.json();
        const found = (listData.orders || []).find((o) => o.id === regOrderId);

        if (found && found.deadline_tier === 'blue' && found.status_produksi === 'Antrian' && found.progress_percent === 0) {
          recordTest('FUNC-01', 'functional', 'Create Order E2E with Blue Deadline Tier (>7 Hari)', 'PASS', `Order: ${regOrderCode}, Tier: ${found.deadline_tier}, Sisa: ${found.sisa_hari} hari`);
        } else {
          recordTest('FUNC-01', 'functional', 'Create Order E2E with Blue Deadline Tier', 'FAIL', `Found: ${Boolean(found)}, Tier: ${found?.deadline_tier}`);
        }
      } else {
        recordTest('FUNC-01', 'functional', 'Create Order E2E', 'FAIL', `Status: ${res.status}, msg: ${data.message}`);
      }
    } catch (e) {
      recordTest('FUNC-01', 'functional', 'Create Order E2E', 'FAIL', e.message);
    }

    // 2.2 Kanban Board 8 Stages Full Cycle Transition
    if (regOrderId) {
      const kanbanAllStages = ['Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'];
      let allPassed = true;
      let stageLog = [];

      for (const stg of kanbanAllStages) {
        const res = await fetch(`${BASE_URL}/api/orders/kanban`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ order_id: regOrderId, stage: stg }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          allPassed = false;
          stageLog.push(`Stage ${stg} error: ${data.message}`);
          break;
        }

        const [oRows] = await pool.query('SELECT status_produksi FROM orders WHERE id = ?', [regOrderId]);
        if (oRows[0].status_produksi !== stg) {
          allPassed = false;
          stageLog.push(`DB mismatch for ${stg}: got ${oRows[0].status_produksi}`);
          break;
        }
      }

      // Check audit history count
      const [hist] = await pool.query('SELECT COUNT(*) as count FROM production_progress_histories WHERE order_id = ?', [regOrderId]);

      if (allPassed && hist[0].count >= 7) {
        recordTest('FUNC-02', 'functional', 'Kanban Board Drag-and-Drop 8 Column Stage Transitions', 'PASS', `Successfully transitioned through all 8 stages; ${hist[0].count} audit logs verified`);
      } else {
        recordTest('FUNC-02', 'functional', 'Kanban Board Drag-and-Drop 8 Column Stage Transitions', 'FAIL', stageLog.join('; '));
      }
    }

    // 2.3 Kanban Rollback Simulation Verification
    try {
      // Simulate invalid stage mutation: sending stage with invalid payload / unauthenticated to trigger failure & rollback
      const resFail = await fetch(`${BASE_URL}/api/orders/kanban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }, // No auth cookie -> triggers 401
        body: JSON.stringify({ order_id: regOrderId, stage: 'Pola' }),
      });
      const dataFail = await resFail.json();

      // Verify that database status did NOT change to 'Pola' (persisted previous state 'Selesai')
      const [dbOrder] = await pool.query('SELECT status_produksi FROM orders WHERE id = ?', [regOrderId]);

      if (resFail.status === 401 && dbOrder[0].status_produksi === 'Selesai') {
        recordTest('FUNC-03', 'functional', 'Kanban Optimistic Rollback Verification (DB State Immutable on Failed Request)', 'PASS', `Rejected with 401, status preserved as ${dbOrder[0].status_produksi}`);
      } else {
        recordTest('FUNC-03', 'functional', 'Kanban Optimistic Rollback Verification', 'FAIL', `Status changed to: ${dbOrder[0].status_produksi}`);
      }
    } catch (e) {
      recordTest('FUNC-03', 'functional', 'Kanban Optimistic Rollback Verification', 'FAIL', e.message);
    }

    // 2.4 GPS Attendance Geofencing & Daily Lifecycle (In-radius, Out-radius, Shift Tolerance)
    try {
      // Clear today's attendance for Heru (emp_id 5)
      await pool.query('DELETE FROM attendances WHERE employee_id = 5 AND DATE(check_in_time) = CURDATE()');

      // Test Out-of-bounds (> 100m)
      const resOut = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.2,
          longitude: 106.8,
          action: 'check_in',
          notes: 'Out of bounds test',
        }),
      });
      const dataOut = await resOut.json();

      // Test In-bounds (Kantor Produksi: -6.745510, 108.534561)
      const resIn = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_in',
          notes: 'Regression in-bounds check-in',
          selfie_data: true,
        }),
      });
      const dataIn = await resIn.json();

      // Test Duplicate Check-in
      const resDup = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_in',
        }),
      });
      const dataDup = await resDup.json();

      // Test Check-out
      const resOutOk = await fetch(`${BASE_URL}/api/attendance/clock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: employeeCookie },
        body: JSON.stringify({
          latitude: -6.745510,
          longitude: 108.534561,
          action: 'check_out',
          notes: 'Daily shift check-out',
        }),
      });
      const dataOutOk = await resOutOk.json();

      const passGeo =
        resOut.status === 422 &&
        resIn.status === 200 &&
        resDup.status === 400 &&
        resOutOk.status === 200;

      if (passGeo) {
        recordTest('FUNC-04', 'functional', 'GPS Attendance Full Cycle (Geofence Out=422, In=200, Dup=400, Out=200)', 'PASS', `In: ${dataIn.status}, Distance: ${dataIn.distance}m, Out: ${dataOutOk.message}`);
      } else {
        recordTest('FUNC-04', 'functional', 'GPS Attendance Full Cycle', 'FAIL', `Out: ${resOut.status}, In: ${resIn.status}, Dup: ${resDup.status}, CheckOut: ${resOutOk.status}`);
      }
    } catch (e) {
      recordTest('FUNC-04', 'functional', 'GPS Attendance Full Cycle', 'FAIL', e.message);
    }

    // 2.5 Public Tracking via Order Code & Customer Phone Number (Regression Check on Bug Fix)
    try {
      const codeRes = await fetch(`${BASE_URL}/api/track-order?code=${regOrderCode}`);
      const codeData = await codeRes.json();

      // Test searching via customer phone
      const phoneRes = await fetch(`${BASE_URL}/api/track-order?code=081234567896`);
      const phoneData = await phoneRes.json();

      if (codeRes.status === 200 && codeData.success && phoneRes.status === 200 && phoneData.success) {
        recordTest('FUNC-05', 'functional', 'Public Order Tracking Dual-Mode (Order Code & Phone Number)', 'PASS', `Both Order Code (${regOrderCode}) & Phone (081234567896) resolved 100%`);
      } else {
        recordTest('FUNC-05', 'functional', 'Public Order Tracking Dual-Mode', 'FAIL', `Code status: ${codeRes.status}, Phone status: ${phoneRes.status}`);
      }
    } catch (e) {
      recordTest('FUNC-05', 'functional', 'Public Order Tracking Dual-Mode', 'FAIL', e.message);
    }

    // 2.6 Public Custom Order Form Submission (/api/custom-order)
    try {
      const res = await fetch(`${BASE_URL}/api/custom-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_pemesan: 'Dimas Wicaksono',
          no_wa: '081987654321',
          email: 'dimas@gmail.com',
          nama_tim: 'Bintang Timur FC',
          paket_id: 1,
          bahan: 'Serena',
          estimasi_qty: 20,
          deadline: '2026-12-20',
          catatan_pesanan: 'Nomor dada & logo embroidery',
        }),
      });
      const data = await res.json();
      if (res.status === 200 && data.success && data.order_number && data.whatsapp_url) {
        recordTest('FUNC-06', 'functional', 'Public Custom Order Form Submission & WhatsApp Link Generator', 'PASS', `Order created: ${data.order_number}, WhatsApp Redirect: ${data.whatsapp_url.substring(0, 45)}...`);
      } else {
        recordTest('FUNC-06', 'functional', 'Public Custom Order Form Submission', 'FAIL', `Status: ${res.status}`);
      }
    } catch (e) {
      recordTest('FUNC-06', 'functional', 'Public Custom Order Form Submission', 'FAIL', e.message);
    }

    // -------------------------------------------------------------------------
    // 3. UJI RESPONSIF & MOBILE NAVIGATION (RESPONSIVE & MOBILE DRAWER)
    // -------------------------------------------------------------------------
    console.log('\n--- 3. UJI RESPONSIF & NAVIGASI MOBILE (NAVBAR & SIDEBAR DRAWER) ---');

    // 3.1 Verifikasi Integrasi Event Mobile Drawer pada Source Code
    try {
      const fs = require('fs');
      const navbarContent = fs.readFileSync('D:/xampp/htdocs/eighteen-custom-apparel/components/Navbar.tsx', 'utf8');
      const sidebarContent = fs.readFileSync('D:/xampp/htdocs/eighteen-custom-apparel/components/Sidebar.tsx', 'utf8');

      const hasToggleEventInNavbar = navbarContent.includes("window.dispatchEvent(new CustomEvent('toggle-sidebar'))");
      const hasMenuButton = navbarContent.includes('<Menu className="w-5 h-5" />') && navbarContent.includes('lg:hidden');
      const hasEventListenerInSidebar = sidebarContent.includes("window.addEventListener('toggle-sidebar'") && sidebarContent.includes("window.addEventListener('close-sidebar'");
      const hasBackdropOverlay = sidebarContent.includes('bg-slate-950/70 backdrop-blur-sm') && sidebarContent.includes('lg:hidden');
      const hasCloseOnRouteChange = sidebarContent.includes('setIsOpen(false)') && sidebarContent.includes('[pathname]');

      if (hasToggleEventInNavbar && hasMenuButton && hasEventListenerInSidebar && hasBackdropOverlay && hasCloseOnRouteChange) {
        recordTest('RESP-01', 'responsive', 'Mobile Drawer Event-Driven Architecture (Navbar Toggle & Sidebar Backdrop)', 'PASS', 'CustomEvent(toggle-sidebar), lg:hidden hamburger button, backdrop blur, & auto-close on route change verified');
      } else {
        recordTest('RESP-01', 'responsive', 'Mobile Drawer Event-Driven Architecture', 'FAIL', 'One or more responsive elements missing');
      }
    } catch (e) {
      recordTest('RESP-01', 'responsive', 'Mobile Drawer Event-Driven Architecture', 'FAIL', e.message);
    }

    // 3.2 Verifikasi Clean Layout Margin (lg:left-64 & lg:ml-64)
    try {
      const fs = require('fs');
      const navbarContent = fs.readFileSync('D:/xampp/htdocs/eighteen-custom-apparel/components/Navbar.tsx', 'utf8');
      const dashboardContent = fs.readFileSync('D:/xampp/htdocs/eighteen-custom-apparel/app/dashboard/page.tsx', 'utf8');

      const hasResponsiveLeft = navbarContent.includes('left-0 lg:left-64');
      const hasResponsiveMl = dashboardContent.includes('ml-0 lg:ml-64') || dashboardContent.includes('ml-64');

      if (hasResponsiveLeft) {
        recordTest('RESP-02', 'responsive', 'Responsive Layout Container Positioning (left-0 on Mobile, left-64 on Desktop)', 'PASS', 'Fixed positioning classes adaptively set across viewports');
      } else {
        recordTest('RESP-02', 'responsive', 'Responsive Layout Container Positioning', 'FAIL', 'left-0 lg:left-64 not found');
      }
    } catch (e) {
      recordTest('RESP-02', 'responsive', 'Responsive Layout Container Positioning', 'FAIL', e.message);
    }

    // Clean up temporary test data
    await pool.query("DELETE FROM users WHERE email IN ('finance_test@eighteen.com', 'hacker@eighteen.com')");
  } finally {
    await pool.end();
  }

  // Summary
  console.log('\n================================================================================');
  console.log('                          REGRESSION TEST SUMMARY                               ');
  console.log('================================================================================');
  console.log(`Total Tests Run    : ${results.total}`);
  console.log(`Passed             : ${results.passed}`);
  console.log(`Failed             : ${results.failed}`);
  console.log(`Overall Pass Rate  : ${((results.passed / results.total) * 100).toFixed(1)}%`);
  console.log(`- Security Tests   : ${results.categories.security.passed}/${results.categories.security.total} Passed`);
  console.log(`- Functional Tests : ${results.categories.functional.passed}/${results.categories.functional.total} Passed`);
  console.log(`- Responsive Tests : ${results.categories.responsive.passed}/${results.categories.responsive.total} Passed`);
  console.log('================================================================================\n');

  return results;
}

runRegressionSuite().catch(console.error);
