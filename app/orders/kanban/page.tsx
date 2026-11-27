'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiFetch, jsonInit, roleAccess } from '@/components/apiClient';
import { useSessionUser } from '@/components/useSessionUser';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import KanbanBoard from '@/components/KanbanBoard';
import { Kanban, List, CalendarDays, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Order } from '@/lib/types';

export default function KanbanPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useSessionUser();
  const canEdit = roleAccess(user?.role_name).production;
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const [loadError, setLoadError] = useState('');

  // silent=true: refresh tanpa meng-unmount papan (dipakai setelah gagal simpan / tombol refresh)
  const fetchOrders = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setLoadError('');
    try {
      const data = await apiFetch('/api/orders');
      setOrders(data.orders || []);
    } catch (err: any) {
      setLoadError(err.message || 'Gagal memuat data kanban.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Dipanggil KanbanBoard; melempar error agar board melakukan rollback & menampilkan notifikasi gagal
  const handleStageChange = async (orderId: number, newStage: string) => {
    const data = await apiFetch('/api/orders/kanban', jsonInit('POST', { order_id: orderId, stage: newStage }));
    showToast(data.message || `Pesanan dipindahkan ke ${newStage}`, 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Admin Produksi" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Kanban Alur Produksi"
          subtitle="Visualisasi drag and drop status pengerjaan pesanan apparel (dnd-kit)"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-[1600px] w-full mx-auto space-y-6">
          {/* Toast */}
          {toast && (
            <div
              className={`fixed top-20 left-4 right-4 sm:left-auto sm:right-8 sm:max-w-md z-[70] p-4 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 border animate-fadeIn ${
                toast.type === 'success'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-rose-600 text-white border-rose-500'
              }`}
            >
              {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{toast.message}</span>
            </div>
          )}

          {/* View Toggle Bar */}
          <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/orders"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-800"
              >
                <List className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Tabel Checklist</span>
              </Link>
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-sm shadow-blue-500/30">
                <Kanban className="w-3.5 h-3.5" />
                <span>Kanban Board</span>
              </span>
              <Link
                href="/orders/calendar"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-800"
              >
                <CalendarDays className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Kalender</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={() => fetchOrders(true)}
              disabled={loading || refreshing}
              aria-label="Muat ulang data kanban"
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Kanban Board Container */}
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Memuat papan Kanban...
            </div>
          ) : loadError && orders.length === 0 ? (
            <div className="p-12 text-center text-xs bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-rose-600 dark:text-rose-400 font-semibold">{loadError}</p>
              <button
                type="button"
                onClick={() => fetchOrders()}
                className="mt-3 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
              >
                Coba Lagi
              </button>
            </div>
          ) : (
            <KanbanBoard initialOrders={orders} onStageChange={handleStageChange} canEdit={canEdit} />
          )}
        </main>
      </div>
    </div>
  );
}

