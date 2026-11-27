'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, MessageCircle, Search, ArrowRight, Shirt, LayoutDashboard } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { useSessionUser } from '@/components/useSessionUser';
import { dashboardPathForRole } from '@/components/apiClient';

function OrderSuccessContent() {
  const searchParams = useSearchParams();
  const orderNumber = (searchParams.get('order_number') || '').trim();
  const { user } = useSessionUser();

  // Nomor WA admin diambil dari respons server (sessionStorage) atau env NEXT_PUBLIC_WA_ADMIN; tidak memakai nomor dummy
  const envWa = (process.env.NEXT_PUBLIC_WA_ADMIN || '').replace(/\D/g, '');
  const [waUrl, setWaUrl] = useState<string>('');
  useEffect(() => {
    const buildWa = (phone: string) =>
      `https://wa.me/${phone}?text=${encodeURIComponent(
        `Halo Admin Eighteen, saya telah mengisi formulir custom order dengan Nomor Pesanan: ${orderNumber}. Mohon konfirmasinya. Terima kasih.`
      )}`;
    try {
      const saved = sessionStorage.getItem(`wa_url_${orderNumber}`);
      const adminNumber = (sessionStorage.getItem('admin_wa_number') || '').replace(/\D/g, '');
      if (saved && saved.startsWith('https://wa.me/') && !saved.includes('6281234567890')) {
        setWaUrl(saved);
        return;
      }
      if (/^\d{8,15}$/.test(adminNumber) && adminNumber !== '6281234567890') {
        setWaUrl(buildWa(adminNumber));
        return;
      }
    } catch {
      /* ignore */
    }
    if (/^\d{8,15}$/.test(envWa)) {
      setWaUrl(buildWa(envWa));
    }
  }, [orderNumber, envWa]);

  if (!orderNumber) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4 text-center text-slate-700 dark:text-slate-200">
        <p className="text-sm font-semibold">Nomor pesanan tidak ditemukan.</p>
        <div className="mt-4 flex gap-4 text-xs font-bold">
          <Link href="/custom-order" className="text-blue-600 dark:text-blue-400 hover:underline">Buat Pesanan</Link>
          <Link href="/track-order" className="text-blue-600 dark:text-blue-400 hover:underline">Lacak Pesanan</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4 py-12 text-slate-900 dark:text-white transition-colors duration-200 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <ThemeToggle />
      </div>

      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 text-center mt-10 sm:mt-0 shadow-xl dark:shadow-2xl relative overflow-hidden transition-colors duration-200">
        <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mx-auto mb-6">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <h1 className="text-2xl font-black text-slate-900 dark:text-white mb-2">Pesanan Berhasil Dibuat!</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
          Formulir Anda telah terdaftar di antrian produksi Eighteen. Simpan nomor pesanan berikut untuk melacak progress produksi Anda.
        </p>

        {/* Order Number Box */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 mb-8">
          <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
            Nomor Pesanan Anda
          </span>
          <span className="text-lg sm:text-xl font-black font-mono text-blue-600 dark:text-blue-400 tracking-wider break-all">
            {orderNumber}
          </span>
        </div>

        <div className="space-y-3">
          {/* WhatsApp CTA */}
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4 fill-white" />
              <span>Konfirmasi ke WhatsApp Admin</span>
            </a>
          ) : (
            <div className="w-full py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium">
              Kontak WhatsApp admin belum dikonfigurasi. Pantau status pesanan Anda melalui tombol di bawah.
            </div>
          )}

          {/* Track Order CTA */}
          <Link
            href={`/track-order?code=${encodeURIComponent(orderNumber)}`}
            className="w-full py-3.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700"
          >
            <Search className="w-4 h-4" />
            <span>Lacak Status Pesanan</span>
          </Link>

          {/* Back to Dashboard if staff or Home */}
          <div className="pt-2 flex items-center justify-center gap-4 text-xs font-medium">
            {user && (
              <>
                <Link
                  href={dashboardPathForRole(user.role_name)}
                  className="inline-flex items-center gap-1.5 py-2.5 -my-2.5 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Ke Dasbor</span>
                </Link>
                <span className="text-slate-300 dark:text-slate-700">•</span>
              </>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 py-2.5 -my-2.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
            >
              <span>Beranda</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-white">Memuat...</div>}>
      <OrderSuccessContent />
    </Suspense>
  );
}
