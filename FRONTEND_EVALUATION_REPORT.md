# Dokumen Evaluasi Teknis Frontend Next.js 14
## Proyek: Eighteen Custom Apparel ERP
**Disusun oleh:** NEXUS (Frontend Engineer)  
**Penerima:** ARGUS (Project Manager)  
**Tanggal:** 27 November 2026  
**Status Target:** Next.js 14.2.18 (App Router), React 18.3.1, TypeScript 5.6.3, Tailwind CSS 3.4.19  

---

## 1. RINGKASAN EKSEKUTIF & HASIL BUILD

Pemeriksaan menyeluruh pada direktori `app/`, `components/`, dan konfigurasi build pada proyek Eighteen Custom Apparel ERP telah selesai dilakukan. 

### Status Kesiapan Build (`npm run build`)
- **Status Kompilasi:** **BERHASIL (Exit Code: 0)**
- **Total Rute:** 41 rute (halaman antarmuka statis/dinamis dan API route handlers).
- **Analisis Ukuran Bundle:**
  - Shared JS Chunk: **87.2 kB**
  - `/orders/[id]/notes`: **139 kB** (First Load JS: **234 kB**) — *Terberat karena dependensi TipTap & StarterKit*.
  - `/orders/calendar`: **84.8 kB** (First Load JS: **180 kB**) — *Tinggi karena dependensi FullCalendar*.
  - `/orders/kanban`: **23.1 kB** (First Load JS: **119 kB**) — *Dikelola @dnd-kit*.
  - Rata-rata halaman modul lainnya: **2.2 kB - 10.3 kB** (First Load JS: ~98 kB - 106 kB).
- **Catatan Konfigurasi:**
  - `tsconfig.json` menyetel `"strict": false`.
  - `next.config.js` menyetel `eslint: { ignoreDuringBuilds: true }` dan `reactStrictMode: false`. Disarankan untuk mengaktifkan strict mode bertahap demi keandalan enterprise ERP.

---

## 2. AUDIT SERVER COMPONENTS VS CLIENT COMPONENTS ('use client')

### Temuan Arsitektur
1. **Dominasi Client Components (SPA Anti-Pattern pada App Router):**
   - Dari 17 berkas halaman (`page.tsx`), **15 halaman menggunakan direktif `'use client'`**.
   - Hanya `app/layout.tsx` dan `app/page.tsx` (Public Landing Page) yang berjalan sebagai React Server Component (RSC).
   - Halaman krusial seperti `/dashboard`, `/orders`, `/orders/kanban`, `/orders/calendar`, `/attendances`, `/invoices`, dan `/payments` sepenuhnya dieksekusi di sisi klien.

2. **Dampak Performa & UX:**
   - **Network Request Waterfall:** Client harus mengunduh shell HTML kosong -> mengunduh bundle JavaScript -> mengeksekusi JavaScript di browser -> baru kemudian memicu `fetch('/api/...')` di dalam `useEffect`. Hal ini menyebabkan *Cumulative Layout Shift (CLS)* dan waktu tunggu data muncul lebih lama.
   - **Flash of Loading Content:** Seluruh halaman menampilkan teks/state loading lokal secara berkedip saat pertama kali dibuka.
   - **Keamanan Token:** Sesi otentikasi divalidasi melalui request klien ke `/api/auth/me` pada mount komponen, alih-alih proteksi di tingkat Server Component / Edge Middleware.

### Rekomendasi Refactoring
- **Pisahkan Kontainer Halaman (Server) dengan Widget Interaktif (Client):**
  - Jadikan `app/orders/page.tsx` sebagai Server Component yang memanggil database/layanan secara langsung di server.
  - Pindahkan filter, tabel, dan modal ke dalam leaf component (`components/orders/OrdersTableClient.tsx`).
- **Gunakan `<Suspense>` Streaming:**
  - Manfaatkan streaming React Server Components untuk menampilkan kerangka antarmuka instan sembari menunggu data database selesai diambil.

---

## 3. EVALUASI KOMPONEN INTERAKTIF

### A. Kanban Board (`components/KanbanBoard.tsx`)
Komponen mengintegrasikan `@dnd-kit/core`, `@dnd-kit/sortable`, dan `@dnd-kit/utilities`.

#### Temuan Kritis & Bug:
1. **Optimistic Update Tanpa Rollback (Risiko Ketidaksinkronan Data):**
   Pada fungsi `handleDragEnd`, state lokal langsung dimutasi ke stage baru:
   ```typescript
   setOrders((prev) =>
     prev.map((o) => (o.id === activeId ? { ...o, status_produksi: targetStage } : o))
   );
   await onStageChange(activeId, targetStage);
   ```
   Jika `onStageChange` (pemanggilan API) gagal karena koneksi terputus atau server mengembalikan error 500, **tidak ada mekanisme rollback**. Kartu tetap berada di kolom tujuan secara visual, padahal di database statusnya tidak berubah.
2. **Desinkronisasi Props `initialOrders`:**
   Komponen menginisialisasi state dengan `useState<Order[]>(initialOrders)`. Jika parent component melakukan fetch ulang atau menerapkan filter baru, `KanbanBoard` tidak akan merespons perubahan tersebut karena tidak memiliki `useEffect` sinkronisasi.
3. **Anomali Dropping Card di Kolom Antrian:**
   Tahap 'Antrian' mencakup status `'Antrian'` dan `'Menunggu Produksi'`. Jika kartu di-drop di atas kartu yang berstatus `'Menunggu Produksi'`, kartu yang digeser secara tidak sengaja memperoleh status `'Menunggu Produksi'`, bukan default target stage kolom `'Antrian'`.
4. **Dukungan Dark Mode:**
   `KanbanCard` dan `KanbanColumn` memiliki warna latar dan teks statis (`bg-white`, `text-slate-800`, `border-slate-200/80`) tanpa kelas `dark:*`. Tampilan menjadi kontras tajam saat dark mode diaktifkan.

#### Rekomendasi Solusi:
- Terapkan rollback pattern pada `handleDragEnd`:
  ```typescript
  const previousOrders = orders;
  setOrders((prev) => ...);
  try {
    await onStageChange(activeId, targetStage);
  } catch (err) {
    setOrders(previousOrders);
    // tampilkan toast error
  }
  ```
- Tambahkan `useEffect(() => { setOrders(initialOrders); }, [initialOrders]);`.
- Lengkapi kelas Tailwind `dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100`.

---

### B. Calendar View (`components/CalendarView.tsx`)
Komponen mengintegrasikan `@fullcalendar/react` dengan plugin `dayGrid`, `timeGrid`, dan `interaction`.

#### Temuan & Evaluasi:
1. **Impor Statis Komponen Pustaka DOM-Heavy:**
   Di `app/orders/calendar/page.tsx`, `CalendarView` diimpor secara statis:
   `import CalendarView from '@/components/CalendarView';`
   Meskipun proses build berhasil, pustaka FullCalendar yang memanipulasi objek DOM rentan memicu hydration mismatch pada siklus render SSR. Selain itu, ukuran bundle awal halaman membengkak hingga 180 kB.
2. **Validasi Tanggal Deadline:**
   Pewarnaan event berdasarkan deadline (`new Date(o.deadline) < new Date()`) belum memeriksa apakah `o.deadline` bernilai valid atau null. Format tanggal non-standar dapat menghasilkan nilai `NaN`.
3. **Integrasi Tema Dark Mode:**
   Konfigurasi styling FullCalendar di `app/globals.css` baru menyetel tema terang (`.fc-toolbar-title`, `.fc-theme-standard td`). Pada mode gelap, teks dan garis kalender tetap bernuansa terang.

#### Rekomendasi Solusi:
- Gunakan Next.js dynamic import dengan `ssr: false`:
  ```typescript
  const CalendarView = dynamic(() => import('@/components/CalendarView'), {
    ssr: false,
    loading: () => <CalendarSkeleton />,
  });
  ```
- Tambahkan CSS override untuk kelas `.dark .fc` agar selaras dengan palet Tailwind Dark Slate.

---

### C. Rich Text Editor (`components/TipTapEditor.tsx`)
Komponen menggunakan `@tiptap/react` dan `@tiptap/starter-kit`.

#### Temuan Kritis (Bug P0):
1. **BUG: Fitur "Sisipkan Template SOP" Tidak Berfungsi:**
   Di `app/orders/[id]/notes/page.tsx`, terdapat tombol `handleInsertTemplate` yang memperbarui state parent `content`. Namun, di `TipTapEditor.tsx`, instance `editor` **hanya membaca prop `content` saat mount pertama kali**:
   ```typescript
   const editor = useEditor({
     extensions: [StarterKit],
     content: content || `<p>${placeholder}</p>`,
     ...
   });
   ```
   Tidak ada `useEffect` yang mendengarkan perubahan `content` prop untuk memanggil `editor.commands.setContent()`. Akibatnya, menekan tombol template **sama sekali tidak mengubah isi editor**.
2. **Placeholder Berubah Menjadi Konten Nyata Dokumen:**
   Kode menginisialisasi `content: content || `<p>${placeholder}</p>``. Teks placeholder `"Tulis catatan atau instruksi spesifikasi produksi..."` dianggap sebagai node HTML riil. Jika staf membuka catatan lalu menekan "Simpan", teks instruksi placeholder tersebut tersimpan permanen ke database.
3. **Styling Elemen Rich Text:**
   Tanpa plugin `@tailwindcss/typography` (`prose`), tag heading (`h1`, `h2`) dan list (`ul`, `ol`) membutuhkan penyesuaian CSS manual. `globals.css` telah memiliki style dasar `.ProseMirror`, namun padding dan nesting list bertingkat masih perlu dioptimalkan.

#### Rekomendasi Solusi:
- Tambahkan sinkronisasi konten di `TipTapEditor.tsx`:
  ```typescript
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content || '');
    }
  }, [content, editor]);
  ```
- Pasang ekstensi resmi `@tiptap/extension-placeholder` untuk placeholder UI visual tanpa mengotori dokumen HTML.

---

## 4. EVALUASI IMPLEMENTASI GEOLOCATION API

Lokasi implementasi: `app/employee/dashboard/page.tsx` (fitur presensi kehadiran karyawan) dan `app/attendances/page.tsx` (rekap admin).

### Temuan Teknis & Celah UX:
1. **Panggilan Tunggal Tanpa Batas Waktu (Timeout):**
   ```typescript
   navigator.geolocation.getCurrentPosition(
     (pos) => { ... },
     (err) => { setGeoError('Izin akses lokasi (GPS) diperlukan untuk validasi absensi.'); },
     { enableHighAccuracy: true }
   );
   ```
   Opsi `enableHighAccuracy: true` digunakan tanpa parameter `timeout` (misal 10.000 ms) dan `maximumAge`. Pada perangkat seluler di dalam ruangan dengan sinyal satelit lemah, peramban dapat menggantung (*hanging*) dalam status mencari sinyal tanpa pernah memicu callback sukses atau error.
2. **Penanganan Error Tidak Granular:**
   API Geolocation peramban menyediakan atribut `err.code`:
   - `1 (PERMISSION_DENIED)`: Pengguna memblokir izin akses lokasi.
   - `2 (POSITION_UNAVAILABLE)`: Perangkat gagal mendeteksi koordinat (GPS mati).
   - `3 (TIMEOUT)`: Waktu tunggu habis.
   Saat ini, seluruh error digabung menjadi satu pesan statis, sehingga karyawan tidak tahu penyebab pasti kegagalan.
3. **Ketiadaan Tombol Retry & Mekanisme Fallback:**
   Jika izin lokasi ditolak atau gagal, tombol absensi dinonaktifkan permanen (`if (!coords) return;`). Tidak disediakan tombol "Refresh GPS / Coba Lagi", sehingga karyawan terpaksa melakukan reload seluruh halaman web. Belum ada fallback absensi berbasis jaringan lokal/IP kantor untuk kondisi darurat.

### Rekomendasi Solusi:
- Lengkapi opsi geolokasi dengan `{ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }`.
- Tangani error per kode spesifik dan sertakan tombol aksi "Deteksi Ulang Lokasi".
- Sediakan opsi request kehadiran manual dengan catatan alasan jika GPS tidak terjangkau.

---

## 5. CLIENT-SIDE STATE, VALIDASI FORM, & FILTER HANDLING

Lokasi implementasi utama: `app/orders/page.tsx` (Tabel Pesanan).

### Temuan:
1. **Manajemen Filter & Search:**
   - Halaman mengelola 7 parameter filter secara modular (`tanggal_masuk`, `deadline`, `package_id`, `status_produksi`, `bahan`, `customer_id`, `lokasi_produksi`).
   - Trigger otomatis berjalan via `useEffect` setiap kali filter dropdown berubah.
   - Kolom pencarian teks (`search`) dipisahkan ke handler submit form terpisah (`handleSearchSubmit`), mencegah pengiriman request berlebihan pada setiap ketukan keyboard. Pendekatan ini efisien dan responsif.
2. **Validasi Formulir Input Pesanan (`Modal.tsx` & form submit):**
   - Validasi saat ini hanya bersandar pada atribut bawaan HTML5 (`required`, `type="date"`, `min="1"`).
   - Validasi logika bisnis di sisi klien belum tersedia (contoh: nominal DP tidak boleh melebihi Total Tagihan, tanggal deadline tidak boleh sebelum tanggal masuk, format nomor WhatsApp pelanggan).
3. **Interaktivitas Cepat (AJAX Toggle Stage):**
   - Fungsi `handleToggleStage` pada tabel pesanan bekerja dengan baik, memperbarui tahapan produksi (Print, Press, Pola, Jahit, Finish) secara responsif dan menampilkan feedback toast instan.

---

## 6. ERROR BOUNDARY, LOADING STATES, & SKELETON

### Temuan:
1. **Ketiadaan File Error Boundary Bawaan Next.js:**
   - Tidak ditemukan berkas `error.tsx` maupun `global-error.tsx` di direktori `app/`.
   - Jika terjadi unhandled exception pada komponen klien (misal: parsing objek data undefined), seluruh aplikasi berisiko mengalami layar putih (*white screen of death*) atau menampilkan unhandled runtime crash bawaan Next.js.
2. **Ketiadaan Berkas `loading.tsx`:**
   - Tidak ditemukan berkas `loading.tsx` pada rute utama.
   - Pemuatan data masih menggunakan render kondisional teks biasa (`if (loading) return <div>Memuat...</div>`). Hal ini menyebabkan pergeseran layout mendadak (*layout jump*) saat data selesai dimuat.
3. **Ketiadaan Halaman 404 Kustom:**
   - Belum terdapat `not-found.tsx` terintegrasi dengan tata letak dashboard Eighteen.

### Rekomendasi Solusi:
- Buat berkas `app/error.tsx` untuk menangkap error pada level segmen rute dengan tombol "Muat Ulang Komponen".
- Buat berkas `app/loading.tsx` dan komponen Skeleton Loader (menggunakan Tailwind shimmer `animate-pulse`) untuk tabel pesanan, kartu ringkasan dashboard, dan kalender.
- Buat `app/not-found.tsx` dengan branding Eighteen Custom Apparel.

---

## 7. MATRIKS PRIORITAS PERBAIKAN REKOMENDASI (ACTION ITEMS)

| No | Modul / Komponen | Isu / Rekomendasi | Tingkat Urgensi | Estimasi Dampak |
|:---|:---|:---|:---:|:---|
| 1 | `TipTapEditor.tsx` | Perbaiki sinkronisasi prop `content` (bug tombol Template SOP) & pasang Placeholder extension | **P0 (Kritis)** | Memperbaiki fungsionalitas pencatatan SPK produksi yang macet |
| 2 | `KanbanBoard.tsx` | Tambahkan rollback state saat API gagal & sinkronkan `initialOrders` | **P1 (Tinggi)** | Mencegah anomali status pesanan antara tampilan visual dan database |
| 3 | `app/error.tsx` & `loading.tsx` | Implementasikan Error Boundary dan Shimmer Skeleton pada Next.js App Router | **P1 (Tinggi)** | Menghilangkan white screen crash & meningkatkan skor Core Web Vitals (CLS) |
| 4 | `app/employee/dashboard` | Perbaiki timeout Geolocation API, granular error code, dan tombol Retry | **P1 (Tinggi)** | Menjamin kelancaran presensi GPS karyawan di berbagai kondisi sinyal |
| 5 | `CalendarView.tsx` | Ubah impor menjadi `next/dynamic` (`ssr: false`) dan lengkapi CSS dark mode | **P2 (Sedang)** | Mengurangi ukuran bundle awal 84.8 kB & mencegah risiko hydration error |
| 6 | Arsitektur `app/*` | Refactor bertahap halaman dashboard & data-table menjadi Server Components | **P2 (Sedang)** | Mengurangi network waterfall dan mempercepat First Contentful Paint (FCP) |

---
*Laporan ini siap diteruskan kepada ARGUS untuk koordinasi tindak lanjut bersama tim pengembang.*
