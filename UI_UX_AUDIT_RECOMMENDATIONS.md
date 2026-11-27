# LAPORAN AUDIT & PANDUAN REKOMENDASI DESAIN UI/UX
## Eighteen Custom Apparel ERP (Next.js 14 App Router + Tailwind CSS)

**Author:** ARIA (UI/UX Designer)  
**Tujuan Dokumen:** Spesifikasi Desain & Asset Handover Komprehensif  
**Target Pelaksana:** NEXUS (Frontend Engineer)  
**Supervisor / Reviewer:** ARGUS (Project Manager)  
**Tanggal:** 27 November 2026  
**Status Dokumen:** READY FOR IMPLEMENTATION (P0 / P1 / P2)  

---

## DAFTAR ISI
1. [Eksekutif Ringkasan & Skor Kematangan UI/UX](#1-eksekutif-ringkasan--skor-kematangan-uiux)
2. [Audit Fondasi Design System & Konsistensi Tema](#2-audit-fondasi-design-system--konsistensi-tema)
3. [Evaluasi Komponen Inti (Core Components)](#3-evaluasi-komponen-inti-core-components)
4. [Evaluasi Halaman Operasional Utama](#4-evaluasi-halaman-operasional-utama)
5. [Evaluasi Absensi GPS & Mobile Employee Experience](#5-evaluasi-absensi-gps--mobile-employee-experience)
6. [Evaluasi Portal Publik (Form Order & Track Order)](#6-evaluasi-portal-publik-form-order--track-order)
7. [Matriks Isu & Roadmap Implementasi Frontend (NEXUS)](#7-matriks-isu--roadmap-implementasi-frontend-nexus)
8. [Panduan Desain & Rekomendasi Kode Spesifik](#8-panduan-desain--rekomendasi-kode-spesifik)

---

## 1. EKSEKUTIF RINGKASAN & SKOR KEMATANGAN UI/UX

Aplikasi Eighteen Custom Apparel ERP dirancang untuk mendukung operasional konveksi jersey, sportswear, dan apparel custom dari hulu (pemesanan publik) ke hilir (5 tahapan workshop: Print, Press, Pola, Jahit, Finish).

### Evaluasi Metrik Desain (Skala 1 - 10):
| Aspek Evaluasi | Skor Saat Ini | Target Pasca-Perbaikan | Catatan Kritis |
|---|:---:|:---:|---|
| **Hierarki Visual & Tipografi** | **7.5 / 10** | **9.5 / 10** | Struktur kartu dan metrik KPI sudah bersih, namun kontras teks sekunder (`text-slate-400`/`500`) di beberapa tabel belum optimal. |
| **Konsistensi Tema (Dark/Light)** | **4.0 / 10** | **9.0 / 10** | **Isu Kritis:** Terjadi pemisahan ekstrem; Landing Page mendukung dual-theme, Admin ERP terkunci di Light Mode, sedangkan Public Forms terkunci di Dark Mode. |
| **Responsivitas & Layout Mobile** | **4.5 / 10** | **9.5 / 10** | **Isu P0:** Navbar & Main Area mengunci `left-64` dan `ml-64`, menyebabkan layout terpotong parah di viewport mobile/tablet (<1024px). |
| **Ergonomi Operasional Workshop** | **7.0 / 10** | **9.0 / 10** | Checklist 5 stage di tabel sangat fungsional, namun ukuran target sentuh checkbox (16px) rawan *mis-tap* pada tablet workshop. |
| **Aksesibilitas & WCAG 2.1 AA** | **5.5 / 10** | **8.5 / 10** | Sebagian modal dan tombol belum memiliki atribut ARIA lengkap, focus trap, dan ukuran target sentuh minimum 44×44px. |

---

## 2. AUDIT FONDASI DESIGN SYSTEM & KONSISTENSI TEMA

### 2.1 Anomali Fragmentasi Tema (Theme Inconsistency)
Saat ini arsitektur tema terfragmentasi menjadi 3 dunia yang tidak saling berbicara:
1. **Public Landing (`app/page.tsx`):** Mendukung dual mode sempurna dengan tombol `ThemeToggle` (`dark:bg-slate-900`, `dark:text-white`).
2. **Staff/Admin ERP (`app/dashboard`, `app/orders`, `app/attendances`, dll):** Hardcoded `bg-slate-50`, `bg-white`, `text-slate-800`. Tidak ada tombol `ThemeToggle` di `Navbar.tsx`, dan jika class `.dark` aktif di `<html>`, warna tabel menjadi tidak terbaca (*contrast clash*).
3. **Public Forms (`app/custom-order`, `app/track-order`, `app/login`):** Hardcoded `bg-slate-900`, `bg-slate-950`, `text-white` tanpa opsi Light Mode, sehingga pengunjung yang berada dalam mode terang di landing page langsung mengalami "efek kejut visual" saat membuka formulir pemesanan.

### 2.2 Standardisasi Color Palette & Semantic Tokens
Perlu dilakukan standardisasi token warna pada `tailwind.config.js`:

```javascript
// Rekomendasi tailwind.config.js
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          500: '#0ea5e9',
          600: '#0284c7', // Warna Primer Utama Eighteen
          700: '#0369a1',
          900: '#0c4a6e',
        },
        stage: {
          antrian: '#64748b', // Slate
          print: '#0284c7',   // Blue
          press: '#9333ea',   // Purple
          pola: '#ea580c',    // Orange
          jahit: '#d97706',   // Amber
          finish: '#059669',  // Emerald
          delivery: '#0d9488',// Teal
          completed: '#16a34a'// Green
        },
        deadline: {
          overdue: '#ef4444', // Red
          urgent: '#f97316',  // Orange (H-1 s/d H-3)
          warning: '#eab308', // Amber (H-4 s/d H-7)
          safe: '#0284c7'     // Blue (> 7 Hari)
        }
      }
    }
  }
}
```

---

## 3. EVALUASI KOMPONEN INTI (CORE COMPONENTS)

### 3.1 `components/Sidebar.tsx`
* **Temuan Masalah:**
  - `w-64 fixed left-0 top-0 z-30` diterapkan tanpa mekanisme buka-tutup (drawer) di layar `<1024px`. Di layar mobile, sidebar menutupi seluruh layar atau tidak dapat ditutup.
  - User profile di footer sidebar (`userName.charAt(0)`) belum memiliki link langsung ke pengaturan profil atau status absensi cepat.
* **Rekomendasi UI/UX:**
  - Tambahkan state `isMobileOpen` yang dapat dikontrol dari hamburger icon di Navbar.
  - Tambahkan overlay backdrop `bg-slate-900/60 backdrop-blur-sm` saat sidebar terbuka di layar mobile.
  - Pada layar desktop (`lg:`), sediakan mode *Collapsible Rail* (`w-20` vs `w-64`) untuk memberikan ruang maksimal saat memantau tabel data produksi yang lebar.

### 3.2 `components/Navbar.tsx`
* **Temuan Masalah:**
  - `fixed top-0 right-0 left-64 z-20` memiliki bug fatal: `left-64` statis membuat navbar bergeser 256px ke kanan di mobile, meninggalkan area kosong di sisi kiri dan memotong konten di sisi kanan.
  - Komponen `ThemeToggle` tidak disertakan di Navbar staf.
  - Tidak ada tombol hamburger menu untuk memicu Sidebar di mobile.
* **Rekomendasi UI/UX:**
  - Ganti class fixed positioning menjadi: `fixed top-0 right-0 left-0 lg:left-64 z-20 transition-all duration-200`.
  - Sisipkan `ThemeToggle` di sebelah kanan badge Role.
  - Tambahkan icon hamburger (`Menu`) di kiri judul untuk viewport mobile (`lg:hidden`).

### 3.3 `components/Modal.tsx`
* **Temuan Masalah:**
  - Struktur background modal `bg-white` polos tanpa token `dark:bg-slate-900` dan `dark:border-slate-800`.
  - Target tombol silang (close button) berukuran 32×32px (`w-8 h-8`), terlalu kecil untuk standar ergonomi jari jemari di perangkat tablet workshop.
  - Belum memiliki aksesibilitas keyboard: belum ada *focus-trapping* otomatis.
* **Rekomendasi UI/UX:**
  - Tambahkan dukungan dark theme: `bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-800 dark:text-slate-100`.
  - Perbesar area klik tombol close menjadi minimal 44×44px (`w-11 h-11 p-2.5`).
  - Tambahkan `role="dialog"` dan `aria-modal="true"` untuk kepatuhan screen reader.

### 3.4 `components/KanbanBoard.tsx`
* **Temuan Masalah:**
  - Kolom selebar `w-72 flex-shrink-0` dalam flex row menyebabkan horizontal scroll tanpa petunjuk visual (*scroll affordance*).
  - Pada layar smartphone (<640px), operator produksi kesulitan melihat seluruh tahapan karena harus menggeser layar bolak-balik secara horizontal.
  - Drag-and-drop berbasis pointer sensor berpotensi konflik dengan gestur scrolling halaman pada layar sentuh.
* **Rekomendasi UI/UX:**
  - Sediakan **Tab Stage Switcher** di perangkat mobile: tombol pill horizontal di atas papan untuk memilih 1 kolom aktif yang ingin dilihat tanpa scroll horizontal berlebihan.
  - Pada kartu pesanan (`KanbanCard`), sediakan *Drag Handle Icon* khusus atau tombol dropdown *"Pindahkan Tahap"* sebagai fallback aksesibilitas di perangkat mobile.
  - Tambahkan indikator visual kapasitas antrian di header kolom (misal: badge `0 pesanan` dengan border putus-putus lembut).

### 3.5 `components/CalendarView.tsx`
* **Temuan Masalah:**
  - FullCalendar menggunakan override styling di `globals.css` dengan warna statis (`#0f172a` dan `#e2e8f0`). Saat mode gelap diaktifkan, teks kalender menghilang ke dalam latar belakang gelap.
  - Tampilan `dayGridMonth` sangat padat di layar mobile; nama tim dan kode order terpotong menjadi titik-titik tak terbaca.
* **Rekomendasi UI/UX:**
  - Gunakan responsivitas view adaptif: deteksi lebar layar, jika `<768px`, otomatis gunakan initialView `listWeek` atau `timeGridDay` agar jadwal tenggat waktu tampil sebagai daftar runut yang mudah dibaca operator.
  - Tambahkan CSS variabel dark mode di `globals.css` untuk kelas `.fc-theme-standard`, `.fc-daygrid-day-number`, dan `.fc-col-header-cell`.

---

## 4. EVALUASI HALAMAN OPERASIONAL UTAMA

### 4.1 Executive Dashboard (`app/dashboard/page.tsx`)
* **Hierarki Informasi:** 
  - 6 Kartu KPI di baris teratas sudah baik, namun nilai perubahan tren (*percentage change vs last month*) belum tersedia, sehingga pimpinan tidak bisa melihat apakah omset/pesanan naik atau turun secara sekilas.
  - Distribusi alur produksi (8 baris progress bar) sangat informatif, namun visualisasi berbentuk horizontal bar polos bisa ditingkatkan dengan warna khas masing-masing tahapan produksi (bukan semuanya biru `#0284c7`).
* **Responsivitas:**
  - Grid 6 kolom (`grid-cols-2 md:grid-cols-3 lg:grid-cols-6`) bekerja baik di desktop, namun pada tablet portrait (768px), 3 kolom menyebabkan kartu agak terhimpit. Dianjurkan `sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6`.

### 4.2 Order Management Table (`app/orders/page.tsx`)
* **Checklist 5 Tahapan Produksi (Print, Press, Pola, Jahit, Finish):**
  - **Kelebihan:** Fitur ini adalah *centerpiece* operasional Eighteen yang sangat luar biasa karena staf workshop dapat langsung mencentang status tanpa harus masuk ke form edit.
  - **Kelemahan UX:**
    1. Checkbox berukuran 16×16px (`w-4 h-4`) di dalam sel tabel `w-12`. Operator workshop yang menggunakan sarung tangan atau jari basah sangat sering salah memencet kolom di sebelahnya (misal ingin centang *Press* malah tertekan *Print* atau *Pola*).
    2. Header tabel memiliki 12 kolom; di tablet, tabel mengalami overflow horizontal yang memutus konteks nama tim dan kode order.
* **Rekomendasi UI/UX Spesifik:**
  - **Sticky Columns:** Jadikan 2 kolom pertama (`Kode Order & Tim`) menempel di sisi kiri (`sticky left-0 bg-white dark:bg-slate-900 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]`).
  - **Ergonomic Toggle Cell:** Ubah sel checkbox menjadi seluruh area sel dapat diklik (`p-0`), berikan efek hover hijau/biru lembut, dan checkbox berukuran minimal 22×22px dengan indikator transisi instan atau micro-animation centang.
  - **Filter Redesign:** Bar filter 7 kolom saat ini memakan ruang vertikal dan sangat padat. Susun ulang menjadi 2 layer:
    - *Layer 1 (Utama):* Search input panjang + Quick Status Filter Chips (Pills: Semua, Aktif, Sedang Produksi, Terlambat, Selesai).
    - *Layer 2 (Lanjutan):* Tombol dropdown accordion *"Filter Spesifik (Bahan, Lokasi, Tanggal)"*.

### 4.3 Detail Order & Catatan Spesifikasi (`app/orders/[id]/notes/page.tsx`)
* **TipTap Editor Toolbar:**
  - Toolbar berada di dalam kartu yang ikut tergulung saat catatan panjang ditulis. Toolbar harus diubah menjadi `sticky top-20 z-10 bg-slate-50 dark:bg-slate-800 border-b`.
  - Tombol *"Sisipkan Template SOP"* adalah fitur UX yang sangat disukai staf produksi, namun perlu ditambahkan opsi modal pilihan template (misal: "Jersey Futsal Full Sublim", "Polo Bordir Komputer", "Jaket Windbreaker").
* **Fitur Cetak SPK (Surat Perintah Kerja):**
  - Saat ini tombol `window.print()` mencetak halaman web apa adanya beserta navbar dan tombol-tombol.
  - **Wajib Dibuatkan:** CSS `@media print` khusus yang menyembunyikan sidebar, navbar, tombol aksi, dan menyusun lembar instruksi teknis ke dalam format cetak A4 bersih berstandar industri garmen lengkap dengan barcode/QR tracking dan kolom tanda tangan pengawas QC.

---

## 5. EVALUASI ABSENSI GPS & MOBILE EMPLOYEE EXPERIENCE

### 5.1 Portal Karyawan Mobile (`app/employee/dashboard/page.tsx`)
* **Isu Kritis (P0 Blocker):**
  - Halaman ini ditargetkan untuk karyawan lapangan/workshop yang mayoritas membuka lewat smartphone saat tiba di pabrik/workshop. Namun halaman ini masih dibungkus komponen desktop `<Sidebar>` dan div `ml-64` serta `<Navbar>` dengan `left-64`.
  - Akibatnya, pada layar HP (360px - 414px), tampilan tergeser 256px ke kanan sehingga tombol *"Absen Masuk"* terpotong keluar dari layar!
* **Rekomendasi Transformasi Mobile First:**
  - Buat layout khusus karyawan bertipe *Standalone App View*:
    - Sembunyikan sidebar desktop di layar mobile.
    - Sediakan Bottom Navigation Bar sederhana (Home Absen, Riwayat, Profil).
    - Tempatkan kartu status GPS di bagian atas dengan visualisasi radar (lingkaran berdenyut hijau jika dalam radius <= 100m kantor, merah/kuning jika di luar radius).
    - Jadikan tombol *"Absen Masuk"* dan *"Absen Keluar"* berukuran penuh (*full-width*, tinggi minimal 56px, ukuran font 16px) dengan haptic/visual feedback yang jelas.

### 5.2 Rekap Absensi HRD (`app/attendances/page.tsx`)
* **Tampilan Data & Foto Selfie:**
  - Tombol thumbnail foto selfie bekerja dengan baik membuka modal. Namun perlu ditambahkan indikator visual peta kecil (koordinat latitude/longitude dengan link langsung ke Google Maps) pada modal preview selfie untuk memudahkan tim HRD memverifikasi kecurangan lokasi (*fake GPS*).
  - Pada layar tablet, tabel absensi 7 kolom harus memiliki layout alternatif berbentuk kartu (*Card View*) jika diakses lewat tablet HRD saat sidak lapangan.

---

## 6. EVALUASI PORTAL PUBLIK (FORM ORDER & TRACK ORDER)

### 6.1 Formulir Pemesanan Custom Apparel (`app/custom-order/page.tsx`)
* **Temuan Masalah:**
  - Form berbentuk satu kolom panjang yang monoton (*single endless form*), sehingga terkesan melelahkan bagi calon pelanggan baru.
  - Tidak ada kalkulator estimasi harga instan (*Live Price Quotation*). Pelanggan memilih bahan dan memasukkan jumlah, tetapi tidak mendapatkan gambaran kisaran total investasi sebelum menekan tombol submit.
  - Tampilan visual terkunci pada latar belakang gelap (`bg-slate-900`), kontras dengan landing page yang bersih.
* **Rekomendasi UI/UX:**
  - **Multi-Step Form Wizard (3 Langkah Interaktif):**
    - *Langkah 1:* Identitas Pemesan & Nama Tim (Kontak WhatsApp, Email).
    - *Langkah 2:* Spesifikasi Apparel (Pilihan Model, Paket Kualitas, Jenis Bahan, Estimasi Qty).
    - *Langkah 3:* Catatan Desain & Upload File Referensi Logo/Mockup (Drag & Drop box).
  - **Floating Price Estimator Card:** Di sisi kanan (desktop) atau bottom sheet (mobile), tampilkan ringkasan pesanan real-time dengan perkiraan harga per pcs dan total estimasi untuk meningkatkan konversi checkout.
  - Sediakan opsi toggle tema atau samakan dengan warna tema default brand Eighteen.

### 6.2 Lacak Pesanan Publik (`app/track-order/page.tsx`)
* **Temuan Masalah:**
  - Timeline status tahapan 5 stage sudah sangat baik dengan ikon dan badge.
  - Namun tidak ada estimasi tanggal selesai per tahapan (*stage ETA*), hanya deadline akhir.
  - Tidak ada tombol aksi cepat *"Hubungi Tim Produksi via WhatsApp"* yang otomatis membawa pesan berisi nomor order tersebut.
* **Rekomendasi UI/UX:**
  - Tambahkan tombol CTA: *"Ada Pertanyaan Terkait Pesanan Ini? Chat WhatsApp Customer Care"* dengan URL `wa.me` yang membawa pesan otomatis: `"Halo CS Eighteen, saya ingin bertanya tentang progres pesanan [NOMOR_ORDER] atas nama tim [NAMA_TIM]"`.
  - Berikan micro-interaction: animasi progres bar pengisian persentase saat halaman selesai dimuat.

---

## 7. MATRIKS ISU & ROADMAP IMPLEMENTASI FRONTEND (NEXUS)

Berikut pembagian tugas konkret dengan prioritas teknis untuk diimplementasikan oleh NEXUS (Frontend Engineer):

| Prioritas | Komponen / File | Masalah UI/UX | Tindakan Implementasi | Estimasi Kesulitan |
|:---:|---|---|---|:---:|
| **P0 (Kritis)** | `components/Navbar.tsx` & Layouts | `left-64` statis merusak layout mobile di seluruh aplikasi. | Ganti `left-64` menjadi `left-0 lg:left-64`. Tambahkan hamburger toggle untuk mobile sidebar. | Rendah (30 Menit) |
| **P0 (Kritis)** | `app/employee/dashboard/page.tsx` | Karyawan di HP terhalang sidebar desktop untuk absen GPS. | Terapkan mobile-friendly container, hilangkan `ml-64` di mobile, buat layout full-screen responsif. | Sedang (1 Jam) |
| **P1 (Tinggi)** | `app/orders/page.tsx` | Target sentuh checkbox 5 stage terlalu kecil & tabel terpotong di tablet. | Buat sticky columns untuk Kode & Tim, perbesar area sentuh checkbox, rapikan filter 7 kolom menjadi pills + collapsible. | Sedang (2 Jam) |
| **P1 (Tinggi)** | Seluruh Aplikasi & `globals.css` | Fragmentasi Dark/Light theme tidak sinkron. | Tambahkan `ThemeToggle` ke `Navbar.tsx`, perbaiki class `dark:` di Modal, Kanban, Table, dan FullCalendar. | Sedang (2 Jam) |
| **P1 (Tinggi)** | `app/custom-order/page.tsx` | Form publik panjang dan tidak ada perkiraan harga. | Rancang ulang menjadi multi-step wizard + widget estimasi kalkulasi harga instan. | Sedang (2 Jam) |
| **P2 (Penyempurnaan)** | `components/KanbanBoard.tsx` | Geser kartu sulit di layar sentuh HP. | Tambahkan tab filter stage untuk mobile + tombol quick stage transition. | Sedang (1.5 Jam) |
| **P2 (Penyempurnaan)** | `app/orders/[id]/notes/page.tsx` | Cetak SPK masih menampilkan navigasi web. | Buat stylesheet `@media print` untuk lembar kerja produksi A4 siap cetak. | Rendah (1 Jam) |
| **P2 (Penyempurnaan)** | `app/track-order/page.tsx` | Kurang interaksi langsung ke customer service. | Tambahkan tombol WhatsApp direct-link dengan template pesan otomatis. | Rendah (30 Menit) |

---

## 8. PANDUAN DESAIN & REKOMENDASI KODE SPESIFIK

### 8.1 Solusi Perbaikan Responsif pada `components/Navbar.tsx` & `components/Sidebar.tsx`

```tsx
// Cuplikan Solusi Navbar Responsif
<header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 fixed top-0 right-0 left-0 lg:left-64 z-20 px-4 sm:px-8 flex items-center justify-between transition-all duration-200">
  <div className="flex items-center gap-3">
    {/* Mobile Hamburger Button */}
    <button
      type="button"
      onClick={onToggleSidebar}
      className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
      aria-label="Buka Menu"
    >
      <Menu className="w-5 h-5" />
    </button>
    <div>
      <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">{title}</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:block">{subtitle}</p>
    </div>
  </div>

  <div className="flex items-center gap-3">
    {/* Dark/Light Theme Toggle */}
    <ThemeToggle />

    {/* Tracking Shortcut */}
    <Link
      href="/track-order"
      target="_blank"
      className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
    >
      <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
      <span>Tracking</span>
    </Link>

    {/* Role Badge */}
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
      {userRole}
    </span>
  </div>
</header>
```

### 8.2 Solusi Checklist 5 Tahapan Produksi (Ergonomi Target Sentuh)

```tsx
// Cuplikan Target Sentuh Ergonomis di Tabel Checklist Pesanan
<td className="py-2 px-1 text-center bg-blue-50/20 dark:bg-blue-950/10">
  <label className="flex items-center justify-center w-full h-10 cursor-pointer rounded-lg hover:bg-blue-100/50 dark:hover:bg-blue-900/30 transition">
    <input
      type="checkbox"
      checked={Boolean(order.print_status)}
      onChange={() => handleToggleStage(order.id, 'print', Boolean(order.print_status))}
      className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 dark:bg-slate-800 cursor-pointer transition-transform active:scale-90"
    />
  </label>
</td>
```

### 8.3 Solusi Styling FullCalendar untuk Dark Mode di `app/globals.css`

```css
/* FullCalendar Dark Theme Consistency */
.dark .fc {
  --fc-page-bg-color: #0f172a;
  --fc-neutral-bg-color: #1e293b;
  --fc-border-color: #334155;
  --fc-today-bg-color: rgba(2, 132, 199, 0.1);
}
.dark .fc .fc-toolbar-title {
  color: #f8fafc !important;
}
.dark .fc-theme-standard td, 
.dark .fc-theme-standard th {
  border-color: #334155 !important;
}
.dark .fc .fc-col-header-cell-cushion,
.dark .fc .fc-daygrid-day-number {
  color: #cbd5e1 !important;
}

/* Print SPK Stylesheet */
@media print {
  aside, header, nav, button, .no-print {
    display: none !important;
  }
  main, .flex-1 {
    margin: 0 !important;
    padding: 0 !important;
    max-width: 100% !important;
  }
  body {
    background: white !important;
    color: black !important;
    font-size: 11pt;
  }
}
```

---

## 9. KESIMPULAN & LANGKAH SELANJUTNYA
Aplikasi Eighteen Custom Apparel ERP memiliki fondasi arsitektur fungsional yang sangat kuat dan alur data yang matang. Dengan mengimplementasikan rekomendasi desain ini:
1. Aksesibilitas mobile untuk operator workshop dan absensi GPS akan meningkat secara signifikan dari kondisi tidak responsif menjadi instan dan mulus.
2. Kecepatan kerja staf saat mengubah status pesanan pada tabel akan meningkat berkat target sentuh yang lebih ergonomis dan sticky header/column.
3. Citra profesional brand Eighteen akan konsisten di seluruh spektrum pengguna (Publik, Staf Operasional, dan Manajemen Eksekutif).

*Dokumen ini diserahkan kepada ARGUS (Project Manager) untuk diagendakan ke dalam task breakdown implementasi NEXUS (Frontend Engineer).*
