'use client';

/**
 * Helper fetch terpusat untuk halaman internal.
 * - Mengecek res.ok + flag `success` dari API.
 * - 401 (sesi habis / belum login) → redirect ke /login?next=<halaman saat ini>.
 * - Respons non-JSON (misal HTML error 500) tidak membuat crash, tetapi melempar Error yang jelas.
 */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let redirectingToLogin = false;

export function redirectToLogin() {
  if (typeof window === 'undefined' || redirectingToLogin) return;
  redirectingToLogin = true;
  const next = window.location.pathname + window.location.search;
  window.location.href = `/login?next=${encodeURIComponent(next)}`;
}

export async function apiFetch<T = any>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', ...init });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 0);
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (res.status === 401) {
    redirectToLogin();
    throw new ApiError('Sesi login Anda telah berakhir. Silakan login kembali.', 401);
  }

  if (!res.ok || !data || data.success === false) {
    const fallback =
      res.status === 403
        ? 'Anda tidak memiliki izin untuk mengakses data ini.'
        : res.status === 404
        ? 'Data tidak ditemukan.'
        : `Terjadi kesalahan pada server (HTTP ${res.status}).`;
    throw new ApiError((data && data.message) || fallback, res.status);
  }

  return data as T;
}

export function jsonInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

/** Halaman tujuan setelah login sesuai role (selaras dengan getDashboardRedirect di lib/auth). */
export function dashboardPathForRole(roleName?: string | null): string {
  const r = (roleName || '').toLowerCase().trim();
  // Matriks RBAC §4 (BUGHUNT_BACKEND.md): Admin juga boleh membuka dasbor eksekutif
  if (r === 'owner' || r === 'super admin' || r === 'admin') return '/dashboard';
  return '/employee/dashboard';
}

/**
 * Hak akses menu/halaman/aksi per role — diselaraskan dengan ROLE_GROUPS di app/api/_lib/http.ts
 * (role riil di tabel `roles`: Super Admin, Owner, Admin, Karyawan, Customer, Finance).
 * Nama lama (HRD, Keuangan, Produksi) tetap dikenali agar kompatibel bila ditambahkan kembali.
 */
export function roleAccess(roleName?: string | null) {
  const r = (roleName || '').toLowerCase().trim();
  const isTop = r === 'owner' || r === 'super admin';
  const isAdmin = isTop || r === 'admin';
  const isFinance = r === 'finance' || r === 'keuangan';
  return {
    executiveDashboard: isAdmin,
    // Halaman Data Karyawan: Super Admin & Owner (matriks RBAC §4)
    employees: isTop || r === 'hrd',
    manageEmployees: isTop || r === 'hrd',
    attendancesRecap: isAdmin || r === 'hrd',
    finance: isTop || isFinance,
    reports: isAdmin || isFinance,
    settings: isAdmin,
    manageRoles: isTop,
    /** ubah/hapus pesanan */
    manageOrders: isAdmin,
    /** checklist tahapan & drag kanban */
    production: isAdmin || r === 'production' || r === 'produksi',
  };
}

/** Cek apakah role boleh membuka path tertentu. Path yang tidak terdaftar = boleh untuk semua user login. */
export function canAccessPath(pathname: string, roleName?: string | null): boolean {
  const a = roleAccess(roleName);
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) return a.executiveDashboard;
  if (pathname.startsWith('/employees')) return a.employees;
  if (pathname.startsWith('/attendances')) return a.attendancesRecap;
  if (pathname.startsWith('/invoices') || pathname.startsWith('/payments')) return a.finance;
  if (pathname.startsWith('/reports')) return a.reports;
  if (pathname.startsWith('/settings')) return a.settings;
  return true;
}

/** Tanggal lokal (bukan UTC) dalam format YYYY-MM-DD untuk input type=date. */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse tanggal/datetime MySQL ("YYYY-MM-DD HH:mm:ss") secara aman lintas browser (Safari). */
export function parseDbDate(value?: string | null): Date | null {
  if (!value) return null;
  const s = String(value);
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? s.replace(' ', 'T') : s;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

export function formatDateTimeId(value?: string | null): string {
  const d = parseDbDate(value);
  if (!d) return value || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatTimeId(value?: string | null): string {
  const d = parseDbDate(value);
  if (!d) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
