'use client';

import React, { useState, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import { 
  BarChart3, 
  TrendingUp, 
  ShoppingBag, 
  Clock, 
  CheckCircle2, 
  Printer, 
  Calendar, 
  DollarSign, 
  Layers 
} from 'lucide-react';
import { formatRupiah } from '@/lib/utils';
import { apiFetch } from '@/components/apiClient';

/** "2026-11" -> "November 2026" (id-ID) */
function formatMonth(ym?: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return ym || '-';
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(Number(m[1]), Number(m[2]) - 1, 1));
}

const ATTENDANCE_LABEL: Record<string, string> = {
  Hadir: 'Hadir Tepat Waktu',
  Terlambat: 'Hadir Terlambat',
  Izin: 'Izin',
  Sakit: 'Sakit',
  Alpha: 'Alpha / Tanpa Keterangan',
};

export default function ReportsPage() {
  const [data, setData] = useState<{
    monthly_sales?: any[];
    stages_distribution?: any[];
    attendance_recap?: any[];
  }>({});
  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState('');

  const fetchReports = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const json = await apiFetch('/api/reports');
      setData(json);
    } catch (e: any) {
      setLoadError(e.message || 'Gagal memuat laporan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const monthlySales = data.monthly_sales || [];
  const stages = data.stages_distribution || [];
  const attendances = data.attendance_recap || [];

  const maxRevenue = Math.max(...monthlySales.map((m) => Number(m.revenue) || 0), 1);
  const totalRevenueAll = monthlySales.reduce((acc, m) => acc + Number(m.revenue || 0), 0);
  const totalQtyAll = monthlySales.reduce((acc, m) => acc + Number(m.total_qty || 0), 0);
  const totalOrdersAll = monthlySales.reduce((acc, m) => acc + Number(m.total_orders || 0), 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Executive Owner" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Laporan Bisnis & Analitik Produksi"
          subtitle="Ringkasan omset penjualan bulanan, utilisasi tahapan produksi, dan rekapitulasi SDM"
        />

        <main className="print-area flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-7xl w-full mx-auto space-y-6">
          {/* Header Action */}
          <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Periode Analisis</div>
              <div className="text-sm font-black text-slate-800 dark:text-slate-100">Performa 6 Bulan Terakhir</div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan</span>
            </button>
          </div>

          {loadError && (
            <div role="alert" className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3 no-print">
              <span>{loadError}</span>
              <button type="button" onClick={fetchReports} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">
                Coba Lagi
              </button>
            </div>
          )}

          {/* 3 Executive High-level Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Omset Penjualan</div>
                <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{formatRupiah(totalRevenueAll)}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Dari 6 periode bulan terakhir</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                <DollarSign className="w-6 h-6" />
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Output Jersey</div>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{totalQtyAll.toLocaleString('id-ID')} Pcs</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Volume produksi tercatat</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                <ShoppingBag className="w-6 h-6" />
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total SPK Dikerjakan</div>
                <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{totalOrdersAll} Pesanan</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Rata-rata {Math.round(totalQtyAll / (totalOrdersAll || 1))} pcs/order</div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30">
                <Layers className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Monthly Revenue Chart Bars */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Tren Omset Bulanan
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Pertumbuhan pendapatan kotor konveksi per bulan</p>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">Memuat grafik analitik...</div>
            ) : monthlySales.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">Belum ada data penjualan tercatat.</div>
            ) : (
              <div className="space-y-4 pt-4">
                {monthlySales.map((item, idx) => {
                  const rev = Number(item.revenue) || 0;
                  const percent = Math.min(100, Math.round((rev / maxRevenue) * 100));

                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{formatMonth(item.month)}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-500 dark:text-slate-400">{Number(item.total_orders || 0)} order ({Number(item.total_qty || 0).toLocaleString('id-ID')} pcs)</span>
                          <span className="font-black text-slate-900 dark:text-white">{formatRupiah(rev)}</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3.5 overflow-hidden">
                        <div
                          className="bg-blue-600 h-full rounded-full transition-all duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2 Grid: Stage Distribution & Attendance Recap */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Stage Distribution */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Distribusi Tahapan Produksi
              </h3>

              <div className="space-y-3">
                {stages.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">{loading ? 'Memuat data...' : 'Belum ada data pesanan.'}</div>
                )}
                {stages.map((stg, i) => (
                  <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white text-xs">{stg.stage || 'Antrian'}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{Number(stg.qty || 0).toLocaleString('id-ID')} pcs apparel</div>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                      {stg.count} SPK
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Attendance Recap */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Rekapitulasi Kehadiran (30 Hari Terakhir)
              </h3>

              <div className="space-y-3">
                {attendances.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">{loading ? 'Memuat data...' : 'Belum ada absensi tercatat.'}</div>
                ) : (
                  attendances.map((att, i) => (
                    <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="font-bold text-slate-900 dark:text-white text-xs">
                        {ATTENDANCE_LABEL[att.attendance_status] || att.attendance_status || 'Kehadiran'}
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                        {att.count} Kali
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

