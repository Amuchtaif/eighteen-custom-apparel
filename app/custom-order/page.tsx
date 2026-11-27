'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shirt, ArrowLeft, Send, Sparkles, AlertCircle, LayoutDashboard, UserCheck } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { dashboardPathForRole, localDateString } from '@/components/apiClient';

export default function CustomOrderPage() {
  const router = useRouter();
  const [packages, setPackages] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [staffSession, setStaffSession] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [metaError, setMetaError] = useState('');
  // Batas minimal deadline (H+3 WIB) dari server; fallback dihitung lokal sampai respons tiba
  const [serverMinDeadline, setServerMinDeadline] = useState('');

  const [formData, setFormData] = useState({
    nama_pemesan: '',
    no_wa: '',
    email: '',
    nama_tim: '',
    paket_id: '',
    bahan: 'Dryfit',
    estimasi_qty: 12,
    deadline: '',
    catatan_pesanan: '',
  });

  useEffect(() => {
    // 1. Fetch packages and materials dari endpoint khusus custom-order
    // Paket dari tautan landing page (?package_id=1/2/3) dipilih otomatis bila tersedia
    const requestedPackage = new URLSearchParams(window.location.search).get('package_id');
    fetch('/api/custom-order')
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.message || 'Gagal memuat daftar paket.');
        return data;
      })
      .then((data) => {
        const pkgs = data.packages || [];
        setPackages(pkgs);
        setMaterials(data.materials || []);
        if (typeof data.min_deadline === 'string') setServerMinDeadline(data.min_deadline);
        if (data.whatsapp_number) {
          try {
            sessionStorage.setItem('admin_wa_number', String(data.whatsapp_number));
          } catch {
            /* ignore */
          }
        }
        const match = requestedPackage && pkgs.find((p: any) => String(p.id) === requestedPackage);
        const chosen = match || pkgs[0];
        if (chosen) setFormData((prev) => ({ ...prev, paket_id: String(chosen.id) }));
      })
      .catch((e) => setMetaError(e.message || 'Gagal memuat daftar paket. Muat ulang halaman.'));

    // 2. Cek apakah ada sesi staff aktif
    fetch('/api/auth/me?optional=1')
      .then((res) => res.json())
      .then((data) => {
        if (data.user) {
          setStaffSession(data.user);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const wa = formData.no_wa.replace(/[\s-]/g, '');
    if (!/^(\+62|62|0)8\d{7,12}$/.test(wa)) {
      setError('Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx atau 628xxxxxxxxxx.');
      return;
    }
    if (formData.deadline && formData.deadline < minDateStr) {
      setError('Deadline minimal 3 hari dari hari ini.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/custom-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, no_wa: wa }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gagal mengirim pesanan.');
      }

      // Simpan URL WhatsApp dari server (nomor admin dari tabel settings) untuk halaman sukses
      try {
        if (data.whatsapp_url) sessionStorage.setItem(`wa_url_${data.order_number}`, data.whatsapp_url);
      } catch {
        /* sessionStorage tidak tersedia */
      }
      // Tombol tetap nonaktif sampai pindah halaman (mencegah pesanan ganda)
      router.push(data.redirect_url || `/custom-order/success?order_number=${encodeURIComponent(data.order_number)}`);
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan.');
      setLoading(false);
    }
  };

  const minDate = new Date();
  minDate.setDate(minDate.getDate() + 3);
  const minDateStr = serverMinDeadline || localDateString(minDate);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white py-8 sm:py-12 px-4 selection:bg-blue-600 selection:text-white transition-colors duration-200">
      <div className="max-w-3xl mx-auto">
        {/* Top Header Bar: Navigation & Theme Toggle */}
        <div className="flex items-center justify-between mb-8">
          <Link
            href={staffSession ? dashboardPathForRole(staffSession.role_name) : '/'}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{staffSession ? 'Kembali ke Dashboard Staff' : 'Kembali ke Beranda'}</span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </div>

        {/* Staff Session Active Banner */}
        {staffSession && (
          <div className="mb-6 p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                  Sesi Staff Aktif: {staffSession.name} ({staffSession.role_name})
                </p>
                <p className="text-[11px] text-blue-700 dark:text-blue-300">
                  Anda sedang mengakses form input pesanan langsung. Pesanan akan otomatis terdaftar di dashboard.
                </p>
              </div>
            </div>
            <Link
              href={dashboardPathForRole(staffSession.role_name)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex-shrink-0 shadow-sm"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Ke Dashboard</span>
            </Link>
          </div>
        )}

        {/* Card */}
        <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-12 shadow-xl dark:shadow-2xl relative transition-colors duration-200">
          <div className="flex items-start sm:items-center gap-3 mb-6">
            <div className="w-12 h-12 flex-shrink-0 rounded-2xl bg-blue-600 flex items-center justify-center font-black text-white shadow-lg shadow-blue-500/30">
              <Shirt className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Formulir Pemesanan Custom Apparel
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Isi spesifikasi pesanan Anda. Sistem kami akan menerbitkan nomor pesanan dan menghubungkan ke WhatsApp Admin.
              </p>
            </div>
          </div>

          {metaError && (
            <div role="alert" className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{metaError}</span>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Pemesan Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Pemesan / Kontak <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={formData.nama_pemesan}
                  onChange={(e) => setFormData({ ...formData, nama_pemesan: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nomor WhatsApp Aktif <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  placeholder="Contoh: 081234567890"
                  value={formData.no_wa}
                  onChange={(e) => setFormData({ ...formData, no_wa: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Tim / Komunitas
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Garuda Muda FC"
                  value={formData.nama_tim}
                  onChange={(e) => setFormData({ ...formData, nama_tim: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  placeholder="nama@email.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>
            </div>

            {/* Spesifikasi Pesanan */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Paket Kualitas <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={formData.paket_id}
                  onChange={(e) => setFormData({ ...formData, paket_id: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                >
                  <option value="">Pilih Paket</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Jenis Bahan
                </label>
                <select
                  value={formData.bahan}
                  onChange={(e) => setFormData({ ...formData, bahan: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                >
                  <option value="Dryfit">Dryfit Jarum (Sporty)</option>
                  <option value="Serena">Serena Premium (Smooth)</option>
                  <option value="Milano">Dryfit Milano (Zigzag)</option>
                  <option value="Cotton Combed">Cotton Combed 30s</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Estimasi Qty (Pcs) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.estimasi_qty}
                  onChange={(e) => setFormData({ ...formData, estimasi_qty: Number(e.target.value) })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Target Deadline Selesai <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                min={minDateStr}
                required
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Catatan Desain, Warna, & Spesifikasi Khusus
              </label>
              <textarea
                rows={4}
                placeholder="Tuliskan warna dominan, kerah (V-neck / O-neck), lengan panjang/pendek, atau detail sponsor..."
                value={formData.catatan_pesanan}
                onChange={(e) => setFormData({ ...formData, catatan_pesanan: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition shadow-xl shadow-blue-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{loading ? 'Mengirim Pesanan...' : 'Kirim Pesanan & Dapatkan Kode Tracking'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
