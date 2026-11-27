# LAPORAN AUDIT MUTU KODE, KEAMANAN (SECURITY AUDIT), & BEST PRACTICES
## Proyek: Eighteen Custom Apparel ERP
**Disusun Oleh:** SENTINEL (Code Quality Engineer)  
**Ditujukan Kepada:** ARGUS (Project Manager & Software Engineering Team Coordinator)  
**Tembusan:** TITAN (Backend Engineer), NEXUS (Frontend Engineer), ORACLE (Database Engineer)  
**Tanggal:** 27 November 2026  
**Status Audit Quality Gate:** ⛔ **REVISION_REQUIRED**  
**ID Task:** `TASK-ETA-005`  
**Target Codebase:** `D:\xampp\htdocs\eighteen-custom-apparel`  

---

## 1. RINGKASAN EKSEKUTIF & STATUS QUALITY GATE

Sebagai Code Quality Engineer dan gerbang mutu kode (*quality gate*), SENTINEL telah menyelesaikan audit statis keamanan (*Static Application Security Testing* - SAST), analisis kepatuhan arsitektur, verifikasi kepatuhan TypeScript, serta telaah standar *clean code* pada seluruh berkas proyek **Eighteen Custom Apparel ERP** (Next.js 14 App Router, TypeScript, MySQL2, Tailwind CSS).

### Keputusan Quality Gate:
> **STATUS: REVISION_REQUIRED (Perbaikan Wajib Sebelum Masuk Fase QA/Pengujian)**
> 
> Ditemukan **3 Celah Kritis (Critical)** dan **4 Celah Tingkat Tinggi (High)** yang berpotensi menyebabkan pengambilalihan hak akses administratif (*privilege escalation*), manipulasi data alur produksi tanpa login (*auth bypass*), dan potensi kebocoran kredensial rahasia pada *source code repository*. Implementasi tidak diizinkan masuk ke tahap pengujian fungsional QA (PHOENIX) atau rilis produksi sebelum seluruh temuan Critical dan High diperbaiki.

### Matriks Distribusi Temuan:
| Tingkat Keparahan (Severity) | Jumlah Temuan | Status Pemenuhan Kriteria |
|---|---|---|
| 🔴 **CRITICAL** | 3 Temuan | ❌ GAGAL (Blocker Rilis) |
| 🟠 **HIGH** | 4 Temuan | ❌ GAGAL (Wajib Revisi) |
| 🟡 **MEDIUM** | 4 Temuan | ⚠️ PERINGATAN (Disarankan) |
| 🔵 **LOW / CODE SMELL** | 4 Temuan | ℹ️ REKOMENDASI REFAKTORISASI |
| **TOTAL TEMUAN** | **15 Temuan** | **STATUS: REVISION_REQUIRED** |

---

## 2. MATRIKS DAFTAR TEMUAN AUDIT LENGKAP

| ID | Kategori | Tingkat | Lokasi Berkas | Deskripsi Singkat Masalah |
|---|---|---|---|---|
| **SEC-01** | Security / Auth | 🔴 **CRITICAL** | `app/api/orders/kanban/route.ts`<br>`app/api/orders/[id]/toggle-progress/route.ts` | **Authentication Bypass:** Pengecekan sesi absen/hilang; fallback ke `userId = 1`. Siapapun tanpa login dapat mengubah status produksi order. |
| **SEC-02** | Security / RBAC | 🔴 **CRITICAL** | `app/api/employees/route.ts`<br>`app/api/employees/[id]/route.ts` | **Privilege Escalation:** Tidak ada verifikasi role RBAC. Pengguna level rendah dapat membuat akun baru atau mengubah role dirinya menjadi Super Admin (`role_id: 1`). |
| **SEC-03** | Security / Secrets | 🔴 **CRITICAL** | `lib/auth.ts`<br>`lib/db.ts` | **Hardcoded Fallback Secrets:** Kredensial database asli dan fallback `JWT_SECRET` statis tertulis mentah di source code repo. |
| **SEC-04** | Security / RBAC | 🟠 **HIGH** | `app/api/invoices/route.ts`<br>`app/api/payments/route.ts`<br>`app/api/reports/route.ts` | **Broken Function Level Access Control (BFLAC):** Modul keuangan dan laporan dapat diakses dan dimanipulasi oleh semua role staff terotentikasi. Proteksi hanya ada di UI (Sidebar). |
| **SEC-05** | Security / Auth | 🟠 **HIGH** | `app/api/settings/*` (5 route handlers) | **Public Unauthenticated Scraping:** Seluruh endpoint `GET /api/settings/*` (offices, roles, positions, departments, shifts) terbuka ke publik tanpa autentikasi. |
| **SEC-06** | Security / XSS | 🟠 **HIGH** | `app/api/orders/[id]/notes/route.ts`<br>`components/TipTapEditor.tsx` | **Stored XSS Risk:** Konten HTML dari TipTap Editor (`notes_html`) disimpan mentah ke basis data tanpa sanitasi sisi server (belum ada DOMPurify/sanitize-html). |
| **SEC-07** | Security / Auth | 🟠 **HIGH** | `app/api/employees/route.ts` (Baris 56) | **Weak Default Password Provisioning:** Karyawan baru yang didaftarkan otomatis diberi password default lemah `password123` tanpa kewajiban reset password. |
| **SEC-08** | Security / Error | 🟡 **MEDIUM** | Seluruh 24 Route Handlers `app/api/*` | **Database Schema Information Disclosure:** Seluruh blok `catch` mengembalikan `error.message` mentah dari driver MySQL2 langsung ke klien HTTP 500. |
| **SEC-09** | Security / Arch | 🟡 **MEDIUM** | Project Root (Missing `middleware.ts`) | **Absence of Server-Side Edge Route Guarding:** Tidak ada `middleware.ts` untuk memproteksi halaman; seluruh autentikasi mengandalkan verifikasi client-side. |
| **SEC-10** | Config / DevOps | 🟡 **MEDIUM** | `.env.example` | **Stale Laravel Configuration:** Berkas `.env.example` masih merupakan artefak warisan Laravel dan tidak mendokumentasikan variabel Next.js. |
| **COD-01** | Concurrency / DB | 🟡 **MEDIUM** | `orders/route.ts`<br>`custom-order/route.ts`<br>`employees/route.ts`<br>`invoices/route.ts` | **Race Condition on Sequence Code:** Penomoran otomatis menggunakan `SELECT COUNT(*)`, menyebabkan tabrakan duplikasi kode saat beban permintaan bersamaan (*concurrent*). |
| **COD-02** | TypeScript | 🔵 **LOW** | `tsconfig.json`<br>Hampir seluruh berkas API | **TypeScript Strict Mode Disabled & Any Abuse:** `"strict": false` di tsconfig dan penggunaan `any` masif (`query<any>`, `catch (error: any)`, `res: any`). |
| **COD-03** | Toolchain | 🔵 **LOW** | `package.json`<br>`next.config.js` | **Missing Linting & Formatting Pipeline:** `eslint` dan `eslint-config-next` belum terinstal; `npm run lint` gagal secara interaktif. |
| **COD-04** | Frontend / Clean | 🔵 **LOW** | `app/orders/[id]/notes/page.tsx` | **Hardcoded Mock User Session:** Identitas pengguna di-hardcode (`userRole="Super Admin" userName="Admin Produksi"`) pada komponen Sidebar halaman notes. |
| **COD-05** | Security / Session | 🔵 **LOW** | `app/api/auth/logout/route.ts` | **Incomplete Cookie Clearing Attributes:** Pembersihan cookie saat logout tidak menyertakan atribut `sameSite` dan `secure` yang sinkron dengan login. |

---

## 3. ANALISIS MENDALAM TEMUAN KEAMANAN (SECURITY AUDIT)

### 3.1. Temuan Kritis 1: Authentication Bypass pada Alur Kanban & Progress Produksi (SEC-01)
- **CWE:** CWE-306 (Missing Authentication for Critical Function)
- **OWASP Top 10:** A01:2021 - Broken Access Control
- **Lokasi Kode:**
  - `app/api/orders/kanban/route.ts` (Baris 7-8)
  - `app/api/orders/[id]/toggle-progress/route.ts` (Baris 7-8)
- **Analisis Kerentanan:**
  Kedua route handler ini mengekstrak sesi menggunakan `getSessionFromRequest(req)`, namun **tidak pernah memeriksa apakah sesi tersebut valid atau null**. Jika request dikirimkan tanpa cookie `auth_token`, variabel `session` bernilai `null`, lalu kode mengeksekusi:
  ```typescript
  const session = getSessionFromRequest(req);
  const userId = session?.user?.id || 1; // Fallback otomatis ke user ID 1 (Super Admin)!
  ```
- **Dampak Keamanan:**
  Siapapun di internet/jaringan lokal tanpa kredensial dapat mengirim request HTTP POST untuk mengubah tahapan order, memicu status selesai, atau memalsukan riwayat produksi (`production_progress_histories`) yang tercatat seolah-olah dilakukan oleh Super Admin.
- **Rekomendasi Perbaikan:**
  Wajib tambahkan pengecekan otentikasi ketat dan verifikasi izin peran produksi:
  ```typescript
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }
  const allowedRoles = ['Super Admin', 'Owner', 'Admin', 'Production', 'Produksi'];
  if (!isAllowedRole(session.user.role_name, allowedRoles)) {
    return NextResponse.json({ success: false, message: 'Forbidden: Hak akses produksi diperlukan.' }, { status: 403 });
  }
  ```

---

### 3.2. Temuan Kritis 2: Privilege Escalation pada Modul Karyawan (SEC-02)
- **CWE:** CWE-269 (Improper Privilege Management), CWE-862 (Missing Authorization)
- **OWASP Top 10:** A01:2021 - Broken Access Control
- **Lokasi Kode:**
  - `app/api/employees/route.ts` (`POST`)
  - `app/api/employees/[id]/route.ts` (`PUT`, `DELETE`)
- **Analisis Kerentanan:**
  Endpoint pembuatan dan pengeditan karyawan hanya memeriksa apakah pemanggil telah login (`if (!session)`), tetapi **tidak memeriksa hak peran pengguna pemanggil**. Seorang pengguna dengan akun level bawah (misalnya staff jahit atau operator print) dapat mengirim request:
  - `POST /api/employees` dengan payload `role_id: 1` untuk mencetak user Super Admin baru.
  - `PUT /api/employees/[id]` dengan payload `role_id: 1` dan password baru untuk menaikkan privilese akun miliknya sendiri menjadi Super Admin atau mereset password akun lain.
- **Dampak Keamanan:**
  Eskalasi hak akses penuh (*horizontal & vertical privilege escalation*) yang berujung pada kompromi total sistem ERP.
- **Rekomendasi Perbaikan:**
  Tambahkan guard otorisasi berbasis peran sebelum pemrosesan mutasi:
  ```typescript
  if (!isAllowedRole(session.user.role_name, ['Super Admin', 'Owner', 'HRD'])) {
    return NextResponse.json({ success: false, message: 'Forbidden: Hanya HRD / Super Admin yang dapat mengelola karyawan.' }, { status: 403 });
  }
  ```

---

### 3.3. Temuan Kritis 3: Kredensial Statis dan JWT Secret Fallback pada Source Code (SEC-03)
- **CWE:** CWE-798 (Use of Hard-coded Credentials)
- **OWASP Top 10:** A07:2021 - Identification and Authentication Failures
- **Lokasi Kode:**
  - `lib/auth.ts`: `const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key-eighteen-apparel-2026';`
  - `lib/db.ts`: `user: process.env.DB_USER || 'amuchtaif'`, `password: process.env.DB_PASSWORD || 'qurmutun'`
- **Analisis Kerentanan:**
  Jika berkas `.env` tidak dimuat (misal karena salah letak pada container production atau environment variable belum di-set), aplikasi tetap berjalan menggunakan kunci JWT dan akun database bawaan yang sudah terekspos di kode sumber. Penyerang dapat membuat token JWT palsu (*token forgery*) dengan payload `{ id: 1, role_name: 'Super Admin' }` yang ditandatangani menggunakan kunci fallback tersebut.
- **Rekomendasi Perbaikan:**
  Gunakan mekanisme *fail-fast* saat inisialisasi:
  ```typescript
  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET) {
    throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is not defined.');
  }
  ```

---

### 3.4. Temuan Tingkat Tinggi: Broken Function Level Access Control pada Keuangan & Master Data (SEC-04 & SEC-05)
- **Analisis Kerentanan:**
  - `components/Sidebar.tsx` menyembunyikan link `/invoices`, `/payments`, `/reports`, `/settings` untuk role non-keuangan/non-admin.
  - Namun di tingkat API (`/api/invoices`, `/api/payments`, `/api/reports`, `/api/settings/*`), verifikasi peran diabaikan. Ini merupakan pelanggaran arsitektur *Defense-in-Depth* (*Security through Obscurity*).
  - Lebih buruk lagi, `GET /api/settings/*` (offices, work-shifts, positions, departments, roles) sama sekali tidak memiliki autentikasi, sehingga data koordinat kantor, radius geofencing, dan struktur organisasi dapat di-scrape secara anonim.
- **Rekomendasi Perbaikan:**
  Terapkan helper middleware atau guard `requireRole(req, allowedRoles)` pada seluruh route handler sensitif.

---

### 3.5. Temuan Tingkat Tinggi: Risiko Stored XSS pada Editor TipTap (SEC-06)
- **CWE:** CWE-79 (Improper Neutralization of Input During Web Page Generation)
- **Lokasi Kode:** `app/api/orders/[id]/notes/route.ts`
- **Analisis Kerentanan:**
  Endpoint `PUT /api/orders/[id]/notes` menerima `notes_html` dari client dan langsung menyimpannya ke kolom `orders.catatan` di database. Saat ini `package.json` tidak memiliki pustaka pembersih HTML (`sanitize-html` atau `isomorphic-dompurify`).
  Jika catatan ini di masa depan dirender menggunakan `dangerouslySetInnerHTML`, dicetak ke format PDF/cetak SPK, atau diakses oleh pihak ketiga, payload jahat berupa tag `<img src=x onerror=...>` atau `<a href="javascript:...">` dapat tereksekusi.
- **Rekomendasi Perbaikan:**
  1. Pasang dependensi `sanitize-html` dan `@types/sanitize-html`.
  2. Lakukan sanitasi di sisi server sebelum query SQL `UPDATE`:
     ```typescript
     import sanitizeHtml from 'sanitize-html';
     
     const cleanHtml = sanitizeHtml(notes_html || '', {
       allowedTags: ['p', 'b', 'i', 's', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'br', 'hr'],
       allowedAttributes: {},
     });
     ```

---

### 3.6. Audit Keamanan Kueri Basis Data (SQL Injection Review)
- **Hasil Evaluasi:**
  - Fungsi dasar pada `lib/db.ts` menggunakan prepared statement melalui `mysql2/promise` (`p.query(sql, params)`).
  - Pada sebagian besar API handler (`orders/route.ts`, `attendances/route.ts`), parameter kueri disalurkan secara aman menggunakan placeholder `?`.
  - Pada `toggle-progress/route.ts`, kolom dinamis `${columnStatus}` dan `${columnAt}` telah diproteksi dengan *whitelist array* (`validStages = ['print', 'press', 'pola', 'jahit', 'finish']`).
- **Peringatan Mutu:**
  - Terdapat potensi bahaya di masa depan jika pola string concatenation `${whereSql}` dimodifikasi tanpa sanitasi parameter. Disarankan menggunakan query builder terstruktur (misal Knex atau Kysely/Drizzle) jika proyek berkembang.
  - Penanganan error kueri (`catch (error: any)`) mengekspos detail pesan internal database ke client (lihat **SEC-08**).

---

## 4. ANALISIS MUTU KODE & STANDAR REKAYASA (CODE QUALITY)

### 4.1. Race Condition pada Pembuatan Nomor Urut Kode (COD-01)
- **Lokasi:**
  - `app/api/orders/route.ts`: `const countRow = await queryOne('SELECT COUNT(*) FROM orders WHERE kode_order LIKE ?', [prefix])`
  - `app/api/custom-order/route.ts`
  - `app/api/employees/route.ts`
  - `app/api/invoices/route.ts`
- **Analisis:**
  Metode `COUNT(*) + 1` rentan terhadap *concurrency collision*. Jika dua order masuk pada milidetik yang sama, kedua kueri akan menghasilkan nomor yang identik (misal `ORD-202611-0005`), sehingga request kedua akan mengalami crash duplicate key.
- **Solusi:**
  Gunakan tabel urutan (*sequence counter*) atomik dengan `SELECT ... FOR UPDATE` dalam transaksi SQL, atau gunakan klausa `MAX(CAST(SUBSTRING(...) AS UNSIGNED)) + 1`.

### 4.2. Pengabaian TypeScript Strict Mode & Overuse Tipe `any` (COD-02)
- Pada `tsconfig.json`, konfigurasi `"strict": false` mematikan fitur esensial seperti `noImplicitAny` dan `strictNullChecks`.
- Akibatnya, hampir seluruh penanganan respons database menggunakan `query<any>` dan blok penangkap error `catch (error: any)`. Hal ini menghilangkan manfaat utama TypeScript dalam mendeteksi bug saat kompilasi.

### 4.3. Ketiadaan Toolchain Linter & Formatter Otomatis (COD-03)
- Skrip `"lint": "next lint"` pada `package.json` tidak dapat dieksekusi secara otomatis karena dependensi `eslint` dan `eslint-config-next` belum terkonfigurasi.
- Pada `next.config.js`, konfigurasi `eslint: { ignoreDuringBuilds: true }` sengaja diaktifkan untuk melewati pemeriksaan saat build. Hal ini melanggar standar rekayasa perangkat lunak enterprise.

---

## 5. REKOMENDASI PERBAIKAN KONKRET & RENCANA TINDAKAN (ACTION PLAN)

### A. Tindakan Prioritas Kritis (Wajib Selesai dalam 24 Jam):
1. **[TITAN - Backend] Perbaiki Autentikasi Kanban & Progress Produksi (SEC-01):**
   - Tambahkan validasi sesi `if (!session) return 401;` pada `app/api/orders/kanban/route.ts` dan `app/api/orders/[id]/toggle-progress/route.ts`.
   - Batasi akses eksekusi hanya untuk peran `['Super Admin', 'Owner', 'Admin', 'Production', 'Produksi']`.
2. **[TITAN - Backend] Kunci Otorisasi Modul Karyawan (SEC-02):**
   - Tambahkan verifikasi peran ketat (`isAllowedRole(session.user.role_name, ['Super Admin', 'Owner', 'HRD'])`) pada endpoint `POST /api/employees` dan `PUT/DELETE /api/employees/[id]`.
3. **[TITAN - Backend] Hapus Kredensial Default dari Kode Sumber (SEC-03):**
   - Hapus string default `'qurmutun'` dan `'amuchtaif'` pada `lib/db.ts`.
   - Hapus string default `'super-secret-jwt-key-eighteen-apparel-2026'` pada `lib/auth.ts`.
   - Terapkan validasi *fail-fast* saat startup.

### B. Tindakan Prioritas Tinggi (Wajib Sebelum Rilis):
4. **[TITAN - Backend] Terapkan Role Guard pada API Keuangan & Master Data (SEC-04 & SEC-05):**
   - Kunci endpoint `/api/invoices` dan `/api/payments` untuk peran `['Super Admin', 'Owner', 'Finance', 'Keuangan']`.
   - Lindungi seluruh `GET /api/settings/*` agar memerlukan sesi login yang valid.
5. **[TITAN & NEXUS] Pasang Sanitasi HTML pada Notes TipTap (SEC-06):**
   - Pasang `sanitize-html` pada backend sebelum menyimpan `notes_html` ke database.
6. **[NEXUS - Frontend] Bersihkan Hardcoded Mock Data (COD-04):**
   - Ambil data sesi dinamis pada `app/orders/[id]/notes/page.tsx` dari context login, jangan menaruh teks statis `"Super Admin"`.
7. **[SENTINEL / DEVOPS] Pembaruan Toolchain & Linting (COD-03):**
   - Buat `.env.example` yang valid untuk Next.js.
   - Konfigurasikan `.eslintrc.json` dan pasang dependensi linter.

---

## 6. KESIMPULAN AUDITOR & REKOMENDASI UNTUK PROJECT MANAGER (ARGUS)

Berdasarkan temuan-temuan di atas, codebase **Eighteen Custom Apparel ERP** memiliki fondasi fitur fungsional yang kaya dan lengkap, namun **memiliki celah keamanan otorisasi (RBAC) dan integritas sesi yang signifikan pada lapisan API Route Handlers**.

**Instruksi Rekomendasi untuk ARGUS (Project Manager):**
1. **Segera kembalikan task implementasi kepada TITAN (Backend Engineer)** untuk menutup celah SEC-01, SEC-02, SEC-03, SEC-04, dan SEC-05.
2. **Instruksikan NEXUS (Frontend Engineer)** untuk membersihkan mock data pada komponen catatan order dan menyinkronkan penanganan sesi.
3. Setelah revisi selesai dikerjakan oleh tim engineer, SENTINEL akan melakukan re-audit verifikasi (*Verification Audit*) untuk mengubah status Quality Gate menjadi **PASS**.

---
*Laporan ini disusun secara objektif dan independen oleh SENTINEL (Code Quality Engineer) sebagai garansi mutu dan keamanan perangkat lunak Eighteen Custom Apparel ERP.*
