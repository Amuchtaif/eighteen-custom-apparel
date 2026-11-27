# LAPORAN AUDIT & EVALUASI TEKNIS ARSITEKTUR BACKEND
## Proyek: Eighteen Custom Apparel ERP
**Disusun Oleh:** TITAN (Backend Engineer)  
**Ditujukan Kepada:** ARGUS (Project Manager & Software Engineering Coordinator)  
**Tanggal:** 27 November 2026  
**Status Audit:** COMPLETED (Audit Selesai)  
**Dokumen Referensi:** Task `TASK-ETA-003`

---

## 1. EXECUTIVE SUMMARY

Audit menyeluruh terhadap implementasi backend API Route Handlers (`app/api/*`) dan pustaka pendukung (`lib/*`) pada proyek **Eighteen Custom Apparel ERP** berbasis Next.js App Router telah selesai dilaksanakan.

Sistem backend ini mengintegrasikan koneksi basis data MySQL2 Promise Pool, autentikasi sesi berbasis JWT melalui HTTP-only Cookie, kalkulasi geofencing absensi karyawan berbasis rumus Haversine, serta alur kanban tahapan produksi 5 tahap (*Print, Press, Pola, Jahit, Finish*).

### Ringkasan Penilaian Arsitektur:
| Aspek Evaluasi | Skor / Status | Catatan Utama |
|---|---|---|
| **Autentikasi & Sesi** | ⚠️ Moderate (6.5/10) | JWT dan cookie secure terpasang baik, customer login berhasil diblokir (403), namun verifikasi role (RBAC) pada API routes belum di-enforce. |
| **Pesanan & Produksi** | ⚠️ Moderate (7.0/10) | Kalkulasi deadline tiering dan alur status produksi bekerja akurat, namun rentan *race condition* pada kode order dan belum ber-transaksi SQL. |
| **Absensi Geofencing** | ⚠️ Moderate (7.0/10) | Rumus Haversine dan penentuan keterlambatan shift presisi, namun terdapat celah *office spoofing* dan dev-provisioning stub. |
| **Keuangan & Master Data**| ⚠️ Moderate (7.0/10) | Sinkronisasi invoice-payment-order otomatis, pengecekan foreign key delete aman, namun minus *ACID database transaction*. |
| **Error Handling & Validasi** | ⚠️ Needs Work (5.5/10) | Bebas unhandled promise rejection, namun belum menggunakan schema validation (Zod) dan error SQL bocor ke client. |

---

## 2. EVALUASI MODUL 1: AUTENTIKASI, SESI & OTORISASI (`app/api/auth/*` & `lib/auth.ts`)

### 2.1. Keamanan Token JWT & Session Handling
- **Implementasi Positif:**
  - Password di-hash menggunakan `bcryptjs` dengan salt round standar (`10`).
  - Token JWT disimpan di dalam `HttpOnly Cookie` (`auth_token`) dengan opsi `sameSite: 'lax'`, `path: '/'`, dan `secure` adaptif terhadap mode production (`process.env.NODE_ENV === 'production'`).
  - Cookie dihapus secara bersih saat logout melalui `expires: new Date(0)`.
- **Celah Keamanan (Vulnerabilities):**
  1. **Hardcoded Fallback JWT Secret:**
     Pada `lib/auth.ts`:
     ```typescript
     const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key-eighteen-apparel-2026';
     ```
     Jika variabel lingkungan `.env` tidak terkonfigurasi, fallback secret yang statis ini rentan didekripsi atau dipalsukan oleh penyerang.
  2. **Stateless Validity & Deactivation Gap:**
     Masa aktif token adalah 7 hari (`expiresIn: '7d'`). Fungsi `verifyToken` hanya memverifikasi signature kriptografis tanpa mengecek status `is_active` user di database. Apabila karyawan dipecat atau dinonaktifkan (`is_active = 0`), token yang telah terbit tetap sah mengakses endpoint API selama 7 hari.

### 2.2. Verifikasi Role & Role-Based Access Control (RBAC)
- **Implementasi Positif:**
  - Helper fungsi `isAllowedRole(roleName, allowedRoles)` telah tersedia di `lib/auth.ts`.
  - Redireksi dashboard spesifik role (`getDashboardRedirect`) membedakan `Owner`/`Super Admin` (`/dashboard`) dan peran staf (`/employee/dashboard`).
- **Celah Keamanan Kritis:**
  - **RBAC Sama Sekali Tidak Di-enforce pada API Route Handlers.** Seluruh endpoint administratif (seperti `DELETE /api/orders/[id]`, `POST /api/settings/roles`, `POST /api/invoices`) hanya mengecek keberadaan sesi (`getSessionFromRequest(req)`), tanpa memeriksa apakah `session.user.role_name` memiliki hak otorisasi untuk tindakan tersebut. Akibatnya, akun dengan role *Penjahit*, *Sales*, atau *Operator Print* dapat menghapus data order atau memanipulasi master data jika mengetahui endpoint API.
  - **Bypass Sesi pada Endpoint Produksi:**
    Pada `app/api/orders/[id]/toggle-progress/route.ts` dan `app/api/orders/kanban/route.ts`:
    ```typescript
    const session = getSessionFromRequest(req);
    const userId = session?.user?.id || 1;
    ```
    Kedua endpoint ini **tidak menolak request unauthenticated (tanpa pengecekan `if (!session) return 401`)**, sehingga siapapun tanpa login dapat memanipulasi progres tahapan produksi pesanan dengan mengatasnamakan `user_id = 1`!

### 2.3. Pembatasan Customer Login
- **Status:** **TERVERIFIKASI & AMAN.**
- Sesuai dengan spesifikasi `task-customer-login-refaktor.md`, `app/api/auth/login/route.ts` secara eksplisit memeriksa:
  ```typescript
  const roleLower = (user.role_name || '').toLowerCase();
  if (roleLower === 'customer') {
    return NextResponse.json(
      { success: false, message: 'Akses tidak diizinkan. Pelanggan tidak memiliki akses login.' },
      { status: 403 }
    );
  }
  ```
- Pelanggan tidak diizinkan masuk ke backoffice. Pelacakan pesanan publik dialihkan sepenuhnya melalui endpoint tanpa autentikasi `/api/track-order`.

---

## 3. EVALUASI MODUL 2: PESANAN & PRODUKSI (`app/api/orders/*`, `/api/custom-order`, `/api/track-order`)

### 3.1. Validasi Payload Pembuatan Order
- **Kondisi Saat Ini:**
  - Pada `app/api/orders/route.ts` (POST), validasi payload masih sangat longgar. Field esensial seperti `customer_id`, `deadline`, `package_id`, dan `nama_team` tidak divalidasi keberadaannya secara ketat sebelum query dijalankan.
  - Jika field foreign key atau not-null bernilai undefined, request langsung melempar SQL Constraint Error (500).
- **Celah Konkurensi Kode Order (Race Condition):**
  - Generator nomor kode order menggunakan query:
    ```typescript
    const countRow = await queryOne<any>('SELECT COUNT(*) as total FROM orders WHERE kode_order LIKE ?', [`${prefix}%`]);
    const nextSeq = (countRow?.total || 0) + 1;
    ```
  - **Risiko:** Jika ada order yang dihapus, `COUNT(*)` akan berkurang sehingga urutan berikutnya bentrok dengan kode order yang sudah ada. Jika ada dua pesanan dibuat bersamaan (konkuren), keduanya akan mendapatkan kode order yang sama dan memicu `ER_DUP_ENTRY` (500).

### 3.2. Kalkulasi Deadline Tiering
- **Implementasi:** Diuji dan diverifikasi pada `lib/utils.ts` -> `calculateDeadlineInfo`:
  - `daysLeft < 0` : **Tier Red (Overdue)** -> `Terlambat X Hari` (`badge: animate-pulse bg-red-50 text-red-700`)
  - `daysLeft == 0` : **Tier Red (Today)** -> `Hari Ini` (`badge: font-bold bg-red-50 text-red-700`)
  - `daysLeft == 1` : **Tier Orange (Tomorrow)** -> `Besok` (`bg-orange-50 text-orange-700`)
  - `daysLeft <= 3` : **Tier Orange** -> `X Hari Lagi` (`bg-orange-50 text-orange-700`)
  - `daysLeft <= 7` : **Tier Yellow** -> `X Hari Lagi` (`bg-amber-50 text-amber-700`)
  - `daysLeft > 7` : **Tier Blue** -> `X Hari Lagi` (`bg-blue-50 text-blue-700`)
- **Evaluasi Logika:** Sangat presisi. Normalisasi jam ke midnight (`setHours(0,0,0,0)`) menjamin selisih hari tidak dipengaruhi oleh jam pembuatan pesanan.

### 3.3. Update Tahapan Produksi & Toggle Progress
- **Tahapan Produksi (5 Stage Pipeline):**
  1. `print` (Print Kain & Sublim)
  2. `press` (Pemanasan / Roll Press)
  3. `pola` (Pemotongan Pola Bahan)
  4. `jahit` (Perakitan & Jahit Pakaian)
  5. `finish` (Quality Control, Finishing, & Packing)
- **Mekanisme Otomasi Status:**
  - Pada `app/api/orders/[id]/toggle-progress/route.ts`, status di-update secara bertingkat:
    - `finish_status = 1` -> Status `Selesai`
    - `jahit_status = 1` -> Status `Finish`
    - `pola_status = 1` -> Status `Jahit`
    - `press_status = 1` -> Status `Pola`
    - `print_status = 1` -> Status `Press`
    - Semua 0 -> Status `Antrian`
  - Setiap perubahan dicatat ke `production_progress_histories` dengan label tahapan dan user_id.
- **Kelemahan Logika Bisnis:**
  - **Tidak Ada Validasi Sekuensial Tahapan:** Sistem mengizinkan operator mencentang tahap `finish` menjadi selesai meskipun tahap `print` atau `press` masih 0. Bila bisnis mewajibkan alur berurutan, perlu ditambahkan validasi prerequisite stage.

### 3.4. Landing Page Custom Order & Pelacakan Publik
- `app/api/custom-order/route.ts`:
  - Menerapkan validasi input yang baik (`nama_pemesan`, `no_wa`, `paket_id`, `estimasi_qty`, `deadline`).
  - Menerapkan mekanisme *Find-or-Create Customer* berdasarkan nomor WhatsApp, menghindari duplikasi customer.
  - Membaca nomor WhatsApp admin secara dinamis dari tabel `settings` (`key = "whatsapp_number"`) dan menyusun deep link URL WhatsApp siap kirim.
- `app/api/track-order/route.ts`:
  - Menyediakan endpoint publik pelacakan pesanan berdasarkan `kode_order` atau `no_wa`.
  - Hanya mengembalikan informasi umum progres tahapan tanpa mengekspos data internal sensitif (seperti user login, catatan rahasia kantor, atau margin harga).

---

## 4. EVALUASI MODUL 3: ABSENSI GEOFENCING (`app/api/attendance/clock/route.ts`)

### 4.1. Verifikasi Matematis Rumus Haversine
Rumus yang diimplementasikan pada `lib/utils.ts` adalah:
$$\Delta\sigma = 2 \arcsin \left( \sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)} \right)$$
$$d = R \cdot \Delta\sigma$$
- Dengan konstanta jari-jari bumi $R = 6.371.000\text{ meter}$.
- **Verifikasi:** Formula Haversine dikonversi ke radian dan dihitung dengan akurat. Pengembalian berupa bilangan bulat meter (`Math.round`) sangat tepat untuk toleransi radius kantor.

### 4.2. Validasi Geofencing Kantor
- Lokasi kantor diambil dari `offices` yang terhubung dengan `employees.office_id` dengan parameter default `radius_meter` (standar 100 meter).
- Jika jarak GPS karyawan $> \text{radius}$, sistem menolak absensi dengan HTTP 422:
  ```json
  {
    "success": false,
    "message": "Di luar radius kantor Kantor Pusat (345 meter). Maksimal radius: 100 meter.",
    "distance": 345,
    "radius": 100
  }
  ```
- **Celah Keamanan Geofencing (Office Spoofing):**
  Pada kode:
  ```typescript
  if (office_id && office_id !== employee.office_id) {
    const customOffice = await queryOne<any>('SELECT * FROM offices WHERE id = ?', [office_id]);
    if (customOffice) { targetOffice = ...; }
  }
  ```
  Client dapat mengirim sembarang `office_id` di body JSON. Karyawan yang berada di luar kantor utamanya bisa mengirim `office_id` cabang lain yang dekat dengannya untuk lolos geofencing. Validasi harus membatasi apakah karyawan memiliki izin lintas kantor (*roaming*).

### 4.3. Dev-Stub Auto-Provisioning Risk
- Terdapat blok fallback:
  ```typescript
  if (!employee) {
    // If user is super admin or admin without employee record, pick or create default
    INSERT INTO employees (user_id, employee_code, ... 'EMP-DEV-...')
  }
  ```
  Ini adalah kode *development stub*. Jika akun non-karyawan melakukan request clock, data dummy `employees` akan terisi otomatis di database production.

### 4.4. Penentuan Status Hadir vs Terlambat
- Jadwal shift diambil dari `work_shifts` (`start_time` dan `late_tolerance_minutes`).
- Toleransi keterlambatan dihitung:
  $$\text{Batas Hadir} = \text{start\_time} + \text{late\_tolerance\_minutes}$$
- Jika `waktu\_checkin > \text{Batas Hadir}`, status dicatat sebagai `'Terlambat'`, jika tidak `'Hadir'`.
- **Catatan Timezone:** Waktu dievaluasi menggunakan `new Date()`. Di lingkungan server Linux atau container yang beroperasi pada zona waktu UTC, waktu lokal Indonesia (WIB = UTC+7) dapat mengalami pergeseran 7 jam jika tidak diatur secara eksplisit ke `Asia/Jakarta`.

---

## 5. EVALUASI MODUL 4: KEUANGAN & MASTER DATA

### 5.1. Invoices & Payments (`/api/invoices`, `/api/payments`)
- **Alur Sinkronisasi Pembayaran:**
  - Input pembayaran pada `/api/payments` melakukan agregasi otomatis `SUM(amount)` dari seluruh record pembayaran untuk invoice terkait.
  - Status invoice diperbarui secara reaktif:
    - Total bayar $\ge$ Tagihan $\rightarrow$ `'paid'`
    - Total bayar $> 0$ $\rightarrow$ `'partially_paid'`
    - Belum ada bayar $\rightarrow$ `'unpaid'`
  - Sekaligus menyinkronkan status di tabel `orders`:
    - `dp = totalPaid`
    - `sisa_tagihan = total_tagihan - totalPaid`
    - `status_pembayaran = ('Lunas' | 'DP' | 'Belum Bayar')`
- **Kelemahan Kritis: Ketiadaan Transaksi Basis Data (Non-Atomic Writes):**
  - Proses pencatatan pembayaran melibatkan 4 query independen:
    1. `INSERT INTO payments`
    2. `SELECT SUM(amount) FROM payments`
    3. `UPDATE invoices SET status = ...`
    4. `UPDATE orders SET dp = ..., sisa_tagihan = ...`
  - Tanpa transaksi (`BEGIN TRANSACTION` ... `COMMIT`), apabila server mengalami timeout atau error pada query ke-3 atau ke-4, uang tercatat di tabel pembayaran tetapi status pesanan dan invoice tidak sinkron (*data inconsistency*).

### 5.2. Master Data Integrity (`/api/settings/*`)
- **Proteksi Relasi Foreign Key:**
  - Endpoint `DELETE /api/settings/roles`: Aman. Memvalidasi penggunaan role pada tabel `users` dan `employees` sebelum menghapus. Menolak dengan HTTP 422 jika masih dipakai.
  - Endpoint `DELETE /api/settings/departments` & `DELETE /api/settings/positions`: Aman. Memvalidasi penggunaan pada tabel `employees` sebelum menghapus.
  - Endpoint `DELETE /api/settings/offices` & `DELETE /api/settings/work-shifts`: **Kurang Proteksi.** Tidak melakukan pengecekan referensi sebelum query delete dijalankan. Jika kantor atau shift masih dipakai oleh karyawan, operasi delete akan gagal pada level database atau meninggalkan foreign key set null/cascade tak terduga.

---

## 6. EVALUASI MODUL 5: ERROR HANDLING, HTTP STATUS CODE & KONEKSI DATABASE

### 6.1. Standarisasi HTTP Status Code
| Skenario | Status Code Saat Ini | Standar Ideal | Status |
|---|---|---|---|
| Autentikasi gagal / Token kosong | `401 Unauthorized` | `401 Unauthorized` | ✅ Standar |
| Customer mencoba login ke dashboard | `403 Forbidden` | `403 Forbidden` | ✅ Standar |
| Akses role tidak diizinkan pada API | *Tidak diperiksa* | `403 Forbidden` | ❌ Belum Ada |
| Validasi input body tidak lengkap | Campuran `400` & `422` | `422 Unprocessable Entity` | ⚠️ Perlu Penyeragaman |
| Resource tidak ditemukan | `404 Not Found` | `404 Not Found` | ✅ Standar |
| Server / Database error | `500 Internal Server Error` | `500 Internal Server Error` | ✅ Standar |

### 6.2. Information Disclosure pada Error Catch
- Seluruh endpoint memiliki penanganan error:
  ```typescript
  catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
  ```
- **Risiko Keamanan:** Mengembalikan `error.message` mentah secara langsung ke client dapat membocorkan struktur tabel MySQL, sintaks query, atau konfigurasi host/path internal kepada publik (*SQL error leakage*). Di environment production, pesan error internal harus di-masking menjadi pesan ramah pengguna, sementara detail teknis dicatat di server log.

### 6.3. Manajemen Koneksi Database (`lib/db.ts`)
- Menggunakan `mysql2/promise` pool dengan `connectionLimit: 10`, `waitForConnections: true`, dan `queueLimit: 0`.
- Penggunaan pool sudah tepat dan mencegah *connection starvation*.
- Namun, belum ada utility function bawaan untuk menjalankan **Database Transaction** (`withTransaction(async (conn) => { ... })`).

---

## 7. MATRIKS INVENTORI & AUDIT ENDPOINT API (24 ROUTES)

| No | Modul | Endpoint | Method | Auth | RBAC | Status Evaluasi | Rekomendasi Perbaikan |
|---|---|---|---|---|---|---|---|
| 1 | Auth | `/api/auth/login` | POST | Public | - | ✅ Valid | Cegah brute-force (rate limiter), amankan secret. |
| 2 | Auth | `/api/auth/logout` | POST | Public | - | ✅ Valid | Sudah membersihkan cookie dengan benar. |
| 3 | Auth | `/api/auth/me` | GET | Session | None | ✅ Valid | Menampilkan data user sesi aktif. |
| 4 | Order | `/api/orders` | GET | Session | None | ⚠️ Warning | Tambahkan pagination limit/offset untuk performa. |
| 5 | Order | `/api/orders` | POST | Session | None | ⚠️ Warning | Tambahkan Zod validation & atomic order code. |
| 6 | Order | `/api/orders/[id]` | GET | Session | None | ✅ Valid | Mengembalikan detail order dan progress 5 tahap. |
| 7 | Order | `/api/orders/[id]` | PUT | Session | None | ⚠️ Warning | Tambahkan validasi hak akses role. |
| 8 | Order | `/api/orders/[id]` | DELETE | Session | None | 🚨 High Risk | Staf non-admin bisa hapus order; wajib RBAC. |
| 9 | Order | `/api/orders/[id]/toggle-progress` | POST | Optional | None | 🚨 High Risk | **Sesi bypass (`userId || 1`)**; wajib wajibkan auth! |
| 10 | Order | `/api/orders/[id]/notes` | GET, PUT | Session | None | ✅ Valid | Catatan produksi HTML tersimpan baik. |
| 11 | Order | `/api/orders/kanban` | POST | Optional | None | 🚨 High Risk | **Sesi bypass (`userId || 1`)**; wajib wajibkan auth! |
| 12 | Order | `/api/orders/calendar` | GET | Session | None | ✅ Valid | Formatting event kalender deadline akurat. |
| 13 | Order | `/api/custom-order` | POST | Public | - | ✅ Valid | Sanitasi input & dynamic WhatsApp admin. |
| 14 | Order | `/api/track-order` | GET | Public | - | ✅ Valid | Pelacakan publik bersih tanpa data sensitif. |
| 15 | Absensi| `/api/attendance/clock` | POST | Session | None | ⚠️ Warning | Celah custom `office_id` & dev auto-provisioning. |
| 16 | Absensi| `/api/attendances` | GET | Session | None | ✅ Valid | Filter pencarian & tanggal berfungsi baik. |
| 17 | Finance| `/api/invoices` | GET, POST| Session | None | ⚠️ Warning | Tambahkan database transaction & RBAC Finance. |
| 18 | Finance| `/api/payments` | GET, POST| Session | None | 🚨 High Risk | **Wajib ACID Transaction** untuk multi-update. |
| 19 | Laporan| `/api/reports` | GET | Session | None | ✅ Valid | Agregasi SQL 6 bulan terakhir optimal. |
| 20 | Dash   | `/api/dashboard/summary` | GET | Session | None | ✅ Valid | 6 widget KPI terhitung cepat dan tepat. |
| 21 | SDM    | `/api/employees` | GET, POST| Session | None | ⚠️ Warning | Batasi pendaftaran hanya untuk HRD / Super Admin. |
| 22 | SDM    | `/api/employees/[id]` | GET, PUT | Session | None | ⚠️ Warning | Sanitasi update password karyawan. |
| 23 | Master | `/api/settings/roles` | CRUD | Session | None | ✅ Valid | Pengecekan relasi sebelum delete sudah aktif. |
| 24 | Master | `/api/settings/offices`, `depts`, `pos`, `shifts` | CRUD | Session | None | ⚠️ Warning | Tambahkan cek relasi pada offices & work-shifts. |

---

## 8. REKOMENDASI RENCANA AKSI (ACTIONABLE ROADMAP)

### Prioritas 0 (Urgent - Keamanan & Integritas Data):
1. **Tutup Celah Auth Bypass:**
   Hapus fallback `const userId = session?.user?.id || 1;` pada `app/api/orders/[id]/toggle-progress/route.ts` dan `app/api/orders/kanban/route.ts`. Kembalikan `401 Unauthorized` jika `!session`.
2. **Implementasikan RBAC Middleware:**
   Buat helper middleware `requireAuth(req, allowedRoles?: string[])` di `lib/auth.ts` dan terapkan pada semua endpoint mutasi (POST, PUT, DELETE) terutama penghapusan pesanan dan master data.
3. **Bungkus Operasi Finansial & Order dalam Database Transaction:**
   Tambahkan fungsi helper `transaction()` pada `lib/db.ts` menggunakan `pool.getConnection()`, `await conn.beginTransaction()`, `commit()`, dan `rollback()`. Terapkan pada pembuatan pesanan (`/api/orders`) dan pencatatan pembayaran (`/api/payments`).
4. **Hapus Auto-Provisioning & Amankan Geofencing:**
   Hapus pembuatan employee otomatis `EMP-DEV-...` pada `app/api/attendance/clock/route.ts` dan batasi absensi hanya pada kantor cabang tempat karyawan ditugaskan (`employee.office_id`).

### Prioritas 1 (Medium - Robustness & Validasi):
1. **Adopsi Schema Validation (Zod):**
   Gunakan Zod untuk memvalidasi struktur body request pada pembuatan order, pembayaran, dan custom order sebelum masuk ke layer database query.
2. **Atomic Generator Kode Order & Invoice:**
   Ganti penomoran berbasis `COUNT(*)` dengan tabel sequence dedicated atau query ber-kunci (*lock*) untuk menghindari `duplicate key exception` saat trafik pesanan padat.
3. **Penyembunyian Pesan Error SQL Internal:**
   Ubah blok catch agar hanya mencatat error ke `console.error` dan mengembalikan pesan generik yang aman ke client pada mode production.

### Prioritas 2 (Penyempurnaan & Fitur Lanjutan):
1. **Integrasi Upload Foto Selfie Absensi:**
   Simpan base64 foto selfie absensi ke direktori fisik `storage/app/public/attendance/` dan simpan path URL-nya ke tabel `attendances`.
2. **Sinkronisasi Timezone Server:**
   Pastikan konfigurasi waktu MySQL dan Node.js disetel ke zona waktu `Asia/Jakarta` (`+07:00`) agar komparasi keterlambatan absensi konsisten di server cloud/staging.

---

*Laporan ini diserahkan kepada ARGUS untuk dikoordinasikan lebih lanjut bersama tim (SENTINEL untuk Security/Quality Review dan PHOENIX untuk skenario pengujian).*
