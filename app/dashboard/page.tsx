'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import { 
  ShoppingBag, 
  DollarSign, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  ArrowRight,
  TrendingUp,
  Users,
  Sparkles
} from 'lucide-react';
import { formatRupiah, formatDate } from '@/lib/utils';
import { apiFetch } from '@/components/apiClient';
import ScrollHint from '@/components/ScrollHint';

const STAGE_ORDER = ['Antrian', 'Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'];

export default function ExecutiveDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState('');

  const loadSummary = () => {
    setLoading(true);
    setLoadError('');
    apiFetch('/api/dashboard/summary')
      .then((resData) => setData(resData))
      .catch((e) => setLoadError(e.message || 'Gagal memuat ringkasan dashboard.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const stats = data?.stats || {};
  const recentOrders = data?.recent_orders || [];
  const stagesBreakdown = data?.stages_breakdown || [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Executive" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar title="Dasbor Eksekutif" subtitle="Ringkasan performa bisnis & operasional Eighteen" />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-7xl w-full mx-auto space-y-8">
          {loadError && (
            <div role="alert" className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <span>{loadError}</span>
              <button type="button" onClick={loadSummary} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">
                Coba Lagi
              </button>
            </div>
          )}

          {/* 6 Top KPI Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                label: 'Total Omset',
                value: formatRupiah(stats.total_revenue || 0),
                icon: DollarSign,
                color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30',
              },
              {
                label: 'Total Pesanan',
                value: `${stats.total_orders || 0}`,
                icon: ShoppingBag,
                color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30',
              },
              {
                label: 'Pesanan Aktif',
                value: `${stats.active_orders || 0}`,
                icon: Clock,
                color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30',
              },
              {
                label: 'Pesanan Selesai',
                value: `${stats.completed_orders || 0}`,
                icon: CheckCircle2,
                color: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30',
              },
              {
                label: 'Pesanan Terlambat',
                value: `${stats.delayed_orders || 0}`,
                icon: AlertTriangle,
                color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30',
              },
              {
                label: 'Absensi Hari Ini',
                value: `${stats.today_attendance || 0} Staff`,
                icon: Users,
                color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30',
              },
            ].map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <div key={idx} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{kpi.label}</span>
                    <div className={`p-1.5 rounded-lg border ${kpi.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <span className="text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight break-words">{loading && !data ? '…' : kpi.value}</span>
                </div>
              );
            })}
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/orders"
              className="p-5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 flex items-center justify-between group hover:opacity-95 transition"
            >
              <div>
                <h3 className="text-sm font-black">Monitoring Pesanan Produksi</h3>
                <p className="text-xs text-blue-100 mt-1">Cek checklist 5 tahapan & deadline</p>
              </div>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              href="/orders/kanban"
              className="p-5 rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/10 flex items-center justify-between group hover:opacity-95 transition border border-slate-800"
            >
              <div>
                <h3 className="text-sm font-black">Kanban Board Produksi</h3>
                <p className="text-xs text-slate-400 mt-1">Seret & lepas pesanan antar tahap</p>
              </div>
              <ArrowRight className="w-5 h-5 text-blue-400 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              href="/orders/calendar"
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm border border-slate-200/80 dark:border-slate-800 flex items-center justify-between group hover:border-blue-400 transition"
            >
              <div>
                <h3 className="text-sm font-black">Kalender Deadline</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Jadwal pengiriman & timeline tim</p>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition" />
            </Link>
          </div>

          {/* Stage Breakdown & Recent Orders Table */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Stages Distribution */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 mb-4">Distribusi Alur Produksi</h3>
              <div className="space-y-3">
                {[...STAGE_ORDER, 'Lainnya'].map((stage) => {
                  // Status di luar 8 tahapan baku (mis. 'Menunggu Produksi') digabung: alias Antrian -> Antrian, sisanya -> Lainnya
                  const count = stagesBreakdown
                    .filter((s: any) => {
                      const st = s.stage === 'Menunggu Produksi' ? 'Antrian' : s.stage;
                      return stage === 'Lainnya' ? !STAGE_ORDER.includes(st) : st === stage;
                    })
                    .reduce((acc: number, s: any) => acc + Number(s.count || 0), 0);
                  if (stage === 'Lainnya' && count === 0) return null;
                  const total = stats.total_orders || 1;
                  const pct = Math.round((count / total) * 100);

                  return (
                    <div key={stage}>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span className="text-slate-700 dark:text-slate-200">{stage}</span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono">{count} order ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recent Orders */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">Pesanan Masuk Terbaru</h3>
                <Link href="/orders" className="inline-flex items-center py-2.5 -my-2.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
                  Lihat Semua →
                </Link>
              </div>

              <ScrollHint className="px-0" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                      <th className="pb-3">Kode Order</th>
                      <th className="pb-3">Tim / Customer</th>
                      <th className="pb-3 text-center">Bahan / Qty</th>
                      <th className="pb-3 text-center">Deadline</th>
                      <th className="pb-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentOrders.map((order: any) => (
                      <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">{order.kode_order}</td>
                        <td className="py-3">
                          <p className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[180px]">{order.nama_team}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{order.customer_name}</p>
                        </td>
                        <td className="py-3 text-center">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{order.bahan}</span>
                          <span className="block font-bold text-blue-600 dark:text-blue-400">{order.qty_esti} pcs</span>
                        </td>
                        <td className="py-3 text-center font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDate(order.deadline)}
                        </td>
                        <td className="py-3 text-center">
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                            {order.status_produksi}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {recentOrders.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {loading ? 'Memuat pesanan terbaru...' : 'Belum ada data pesanan.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

