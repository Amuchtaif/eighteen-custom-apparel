'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { apiFetch, jsonInit, localDateString, roleAccess } from '@/components/apiClient';
import { useSessionUser } from '@/components/useSessionUser';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import ScrollHint from '@/components/ScrollHint';
import { 
  ShoppingBag, 
  Filter, 
  Plus, 
  Search, 
  Kanban, 
  CalendarDays, 
  Edit3, 
  Trash2, 
  FileText, 
  Sparkles, 
  MapPin, 
  Clock, 
  CheckCircle2, 
  AlertTriangle,
  RotateCcw,
  Check,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { formatRupiah, formatDate } from '@/lib/utils';
import { Order } from '@/lib/types';

export default function OrdersIndexPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const { user } = useSessionUser();
  const access = roleAccess(user?.role_name);
  const [summary, setSummary] = useState<any>({});
  const [meta, setMeta] = useState<any>({});
  const [loading, setLoading] = useState(true);

  // Filters state (TASK.md: 7 filters)
  const [search, setSearch] = useState('');
  const [filterTanggalMasuk, setFilterTanggalMasuk] = useState('');
  const [filterDeadline, setFilterDeadline] = useState('');
  const [filterPackage, setFilterPackage] = useState('');
  const [filterStatusProduksi, setFilterStatusProduksi] = useState('');
  const [filterBahan, setFilterBahan] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('');
  const [filterLokasi, setFilterLokasi] = useState('');

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Toast / notification
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Pencarian teks yang sudah "diterapkan" (submit / Enter) & bahan yang di-debounce
  const [appliedSearch, setAppliedSearch] = useState('');
  const [debouncedBahan, setDebouncedBahan] = useState('');
  const [loadError, setLoadError] = useState('');
  const [pendingToggles, setPendingToggles] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'tanggal_masuk' | 'deadline' | 'kode_order' | 'total_tagihan'>('tanggal_masuk');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const requestIdRef = useRef(0);

  const toggleSort = (col: 'tanggal_masuk' | 'deadline' | 'kode_order' | 'total_tagihan') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'kode_order' || col === 'deadline' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  const sortedOrders = useMemo(() => {
    const copy = [...orders];
    const dir = sortDir === 'asc' ? 1 : -1;
    copy.sort((a, b) => {
      if (sortBy === 'total_tagihan') {
        return (Number(a.total_tagihan || 0) - Number(b.total_tagihan || 0)) * dir;
      }
      const va = String((a as any)[sortBy] || '');
      const vb = String((b as any)[sortBy] || '');
      return va.localeCompare(vb) * dir;
    });
    return copy;
  }, [orders, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedOrders.slice(start, start + pageSize);
  }, [sortedOrders, safePage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [orders.length]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedBahan(filterBahan.trim()), 400);
    return () => clearTimeout(t);
  }, [filterBahan]);

  const fetchOrders = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (appliedSearch) params.append('search', appliedSearch);
      if (filterTanggalMasuk) params.append('tanggal_masuk', filterTanggalMasuk);
      if (filterDeadline) params.append('deadline', filterDeadline);
      if (filterPackage) params.append('package_id', filterPackage);
      if (filterStatusProduksi) params.append('status_produksi', filterStatusProduksi);
      if (debouncedBahan) params.append('bahan', debouncedBahan);
      if (filterCustomer) params.append('customer_id', filterCustomer);
      if (filterLokasi) params.append('lokasi_produksi', filterLokasi);

      const data = await apiFetch(`/api/orders?${params.toString()}`);
      // Abaikan respons lama jika filter sudah berubah (mencegah race condition)
      if (requestId !== requestIdRef.current) return;
      setOrders(data.orders || []);
      setSummary(data.summary || {});
      setMeta(data.meta || {});
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setLoadError(err.message || 'Gagal memuat pesanan');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [appliedSearch, filterTanggalMasuk, filterDeadline, filterPackage, filterStatusProduksi, debouncedBahan, filterCustomer, filterLokasi]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (q === appliedSearch) fetchOrders();
    else setAppliedSearch(q);
  };

  const handleResetFilters = () => {
    setSearch('');
    setAppliedSearch('');
    setFilterTanggalMasuk('');
    setFilterDeadline('');
    setFilterPackage('');
    setFilterStatusProduksi('');
    setFilterBahan('');
    setDebouncedBahan('');
    setFilterCustomer('');
    setFilterLokasi('');
  };

  // Toggle stage instant AJAX (Print, Press, Pola, Jahit, Finish)
  const handleToggleStage = async (orderId: number, stage: string, currentStatus: boolean) => {
    const key = `${orderId}-${stage}`;
    if (pendingToggles[key]) return;
    setPendingToggles((p) => ({ ...p, [key]: true }));
    try {
      const newStatus = !currentStatus;
      const data = await apiFetch(`/api/orders/${orderId}/toggle-progress`, jsonInit('POST', { stage, status: newStatus }));

      showToast(data.message || 'Tahapan diperbarui.', 'success');
      // Update local state instantly
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id === orderId) {
            return {
              ...o,
              [`${stage}_status`]: newStatus,
              status_produksi: data.order_status,
              progress_percent: data.percentage,
              completed_stages_count: data.completed_count,
            };
          }
          return o;
        })
      );
    } catch (err: any) {
      showToast(err.message || 'Gagal mengubah status', 'error');
    } finally {
      setPendingToggles((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
    }
  };

  const handleDelete = async (orderId: number, kodeOrder: string) => {
    if (deletingId !== null) return;
    if (!confirm(`Hapus pesanan ${kodeOrder}? Tindakan ini tidak dapat dibatalkan.`)) return;

    setDeletingId(orderId);
    try {
      const data = await apiFetch(`/api/orders/${orderId}`, { method: 'DELETE' });
      showToast(data.message || 'Pesanan dihapus.', 'success');
      fetchOrders();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Admin Produksi" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Monitoring Pesanan Produksi"
          subtitle="Checklist 5 tahapan produksi terintegrasi: Print, Press, Pola, Jahit, Finish"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-7xl w-full mx-auto space-y-6">
          {/* Toast Notification */}
          {toast && (
            <div
              className={`fixed top-20 left-4 right-4 sm:left-auto sm:right-8 sm:max-w-md z-[70] p-4 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 border animate-fadeIn ${
                toast.type === 'success'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-rose-600 text-white border-rose-500'
              }`}
            >
              {toast.type === 'success' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              <span>{toast.message}</span>
            </div>
          )}

          {/* 6 Top Summary KPI Widgets (TASK.md) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Pcs', value: `${summary.total_qty || 0}`, icon: ShoppingBag, color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30' },
              { label: 'Pesanan Aktif', value: `${summary.total_active || 0}`, icon: Clock, color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30' },
              { label: 'Sedang Produksi', value: `${summary.sedang_produksi || 0}`, icon: RotateCcw, color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30' },
              { label: 'Selesai', value: `${summary.selesai || 0}`, icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30' },
              { label: 'Terlambat', value: `${summary.terlambat || 0}`, icon: AlertTriangle, color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30' },
              { label: 'Paket Premium', value: `${summary.premium || 0}`, icon: Sparkles, color: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/30' },
            ].map((s, idx) => {
              const Icon = s.icon;
              return (
                <div key={idx} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.label}</span>
                    <div className={`p-1 rounded-md border ${s.color}`}>
                      <Icon className="w-3 h-3" />
                    </div>
                  </div>
                  <span className="text-base font-black text-slate-800 dark:text-slate-100">{s.value}</span>
                </div>
              );
            })}
          </div>

          {/* Header Action Bar: Views Switcher & Create Modal Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-sm shadow-blue-500/30">
                Tabel Checklist
              </span>
              <Link
                href="/orders/kanban"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-800"
              >
                <Kanban className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Kanban Board</span>
              </Link>
              <Link
                href="/orders/calendar"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-800"
              >
                <CalendarDays className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Kalender</span>
              </Link>
            </div>

            {access.manageOrders && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pesanan Baru</span>
            </button>
            )}
          </div>

          {/* 7 Filter Options Bar (TASK.md) */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Filter & Pencarian Pesanan
              </span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Reset Filter
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {/* Search */}
              <form onSubmit={handleSearchSubmit} className="lg:col-span-2 relative">
                <input
                  type="text"
                  placeholder="Cari kode, nama tim, customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-blue-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-2.5" />
              </form>

              {/* Tanggal Masuk */}
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1">Tanggal masuk</span>
              <input
                type="date"
                title="Filter Tanggal Masuk"
                aria-label="Filter tanggal masuk"
                value={filterTanggalMasuk}
                onChange={(e) => setFilterTanggalMasuk(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              />
              </label>

              {/* Deadline */}
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1">Deadline</span>
              <input
                type="date"
                title="Filter Deadline"
                aria-label="Filter tanggal deadline"
                value={filterDeadline}
                onChange={(e) => setFilterDeadline(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              />
              </label>

              {/* Status Produksi */}
              <select
                value={filterStatusProduksi}
                onChange={(e) => setFilterStatusProduksi(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="">Semua Status</option>
                {['Antrian', 'Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {/* Paket */}
              <select
                value={filterPackage}
                onChange={(e) => setFilterPackage(e.target.value)}
                aria-label="Filter Paket"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="">Semua Paket</option>
                {(meta.packages || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              {/* Customer */}
              <select
                value={filterCustomer}
                onChange={(e) => setFilterCustomer(e.target.value)}
                aria-label="Filter Customer"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="">Semua Customer</option>
                {(meta.customers || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>

              {/* Bahan */}
              <input
                type="text"
                placeholder="Filter Bahan..."
                value={filterBahan}
                onChange={(e) => setFilterBahan(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-blue-500"
              />

              {/* Lokasi Produksi */}
              <select
                value={filterLokasi}
                onChange={(e) => setFilterLokasi(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="">Semua Lokasi</option>
                <option value="Kantor Produksi">Kantor Produksi</option>
                <option value="Studio Desain">Studio Desain</option>
              </select>
            </div>
          </div>

          {/* Orders Table with 5 Stage Checklist (TASK.md) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <ScrollHint />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-4">
                      <button type="button" onClick={() => toggleSort('kode_order')} className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-white transition uppercase">
                        <span>Kode & Tim</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3.5 px-3">Bahan & Paket</th>
                    <th className="py-3.5 px-3 text-center">Jumlah</th>
                    <th className="py-3.5 px-3 text-center">
                      <button type="button" onClick={() => toggleSort('deadline')} className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-white transition uppercase">
                        <span>Deadline & Sisa</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3.5 px-3 text-center">Lokasi</th>
                    {/* 5 Stages Checklists */}
                    <th className="py-3.5 px-2 text-center w-12 bg-blue-50/50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300">Print</th>
                    <th className="py-3.5 px-2 text-center w-12 bg-purple-50/50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300">Press</th>
                    <th className="py-3.5 px-2 text-center w-12 bg-orange-50/50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300">Pola</th>
                    <th className="py-3.5 px-2 text-center w-12 bg-amber-50/50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300">Jahit</th>
                    <th className="py-3.5 px-2 text-center w-12 bg-emerald-50/50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">Finish</th>
                    <th className="py-3.5 px-3 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedOrders.map((order) => {
                    const isPremium = order.package_name?.toLowerCase().includes('premium');
                    const badgeClass =
                      order.deadline_tier === 'red'
                        ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30 animate-pulse'
                        : order.deadline_tier === 'orange'
                        ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30'
                        : order.deadline_tier === 'yellow'
                        ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        : 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30';

                    return (
                      <tr key={order.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition group">
                        {/* Kode & Tim */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded whitespace-nowrap">
                              {order.kode_order}
                            </span>
                            {isPremium && (
                              <span className="p-1 rounded-full bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400" title="Paket Premium">
                                <Sparkles className="w-3 h-3 fill-amber-500" />
                              </span>
                            )}
                          </div>
                          <p className="font-extrabold text-slate-800 dark:text-slate-100 text-xs mt-1 truncate max-w-[160px]">
                            {order.nama_team}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{order.customer_name}</p>
                        </td>

                        {/* Bahan & Paket */}
                        <td className="py-3 px-3">
                          <span className="font-bold text-slate-700 dark:text-slate-200">{order.bahan}</span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{order.package_name}</p>
                        </td>

                        {/* Jumlah */}
                        <td className="py-3 px-3 text-center">
                          <span className="font-extrabold text-slate-800 dark:text-slate-100">{order.qty_esti}</span>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">pcs</span>
                        </td>

                        {/* Deadline (4-tier color) */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <p className="font-medium text-slate-600 dark:text-slate-300">{formatDate(order.deadline)}</p>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border mt-0.5 ${badgeClass}`}>
                            <Clock className="w-2.5 h-2.5" />
                            {order.sisa_hari_text}
                          </span>
                        </td>

                        {/* Lokasi Produksi */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            <MapPin className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
                            {order.lokasi_produksi || 'Kantor Produksi'}
                          </span>
                        </td>

                        {/* Checkbox: Print */}
                        <td className="py-3 px-2 text-center bg-blue-50/20 dark:bg-blue-500/10">
                          <label className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(order.print_status)}
                              onChange={() => handleToggleStage(order.id, 'print', Boolean(order.print_status))}
                              disabled={!access.production || Boolean(pendingToggles[`${order.id}-print`])}
                              aria-label={`Tahap Print ${order.kode_order}`}
                              className="w-5 h-5 rounded text-blue-600 dark:text-blue-400 focus:ring-blue-500 border-slate-300 dark:border-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </td>

                        {/* Checkbox: Press */}
                        <td className="py-3 px-2 text-center bg-purple-50/20 dark:bg-purple-500/10">
                          <label className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(order.press_status)}
                              onChange={() => handleToggleStage(order.id, 'press', Boolean(order.press_status))}
                              disabled={!access.production || Boolean(pendingToggles[`${order.id}-press`])}
                              aria-label={`Tahap Press ${order.kode_order}`}
                              className="w-5 h-5 rounded text-purple-600 dark:text-purple-400 focus:ring-purple-500 border-slate-300 dark:border-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </td>

                        {/* Checkbox: Pola */}
                        <td className="py-3 px-2 text-center bg-orange-50/20 dark:bg-orange-500/10">
                          <label className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(order.pola_status)}
                              onChange={() => handleToggleStage(order.id, 'pola', Boolean(order.pola_status))}
                              disabled={!access.production || Boolean(pendingToggles[`${order.id}-pola`])}
                              aria-label={`Tahap Pola ${order.kode_order}`}
                              className="w-5 h-5 rounded text-orange-600 dark:text-orange-400 focus:ring-orange-500 border-slate-300 dark:border-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </td>

                        {/* Checkbox: Jahit */}
                        <td className="py-3 px-2 text-center bg-amber-50/20 dark:bg-amber-500/10">
                          <label className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(order.jahit_status)}
                              onChange={() => handleToggleStage(order.id, 'jahit', Boolean(order.jahit_status))}
                              disabled={!access.production || Boolean(pendingToggles[`${order.id}-jahit`])}
                              aria-label={`Tahap Jahit ${order.kode_order}`}
                              className="w-5 h-5 rounded text-amber-600 dark:text-amber-400 focus:ring-amber-500 border-slate-300 dark:border-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </td>

                        {/* Checkbox: Finish */}
                        <td className="py-3 px-2 text-center bg-emerald-50/20 dark:bg-emerald-500/10">
                          <label className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(order.finish_status)}
                              onChange={() => handleToggleStage(order.id, 'finish', Boolean(order.finish_status))}
                              disabled={!access.production || Boolean(pendingToggles[`${order.id}-finish`])}
                              aria-label={`Tahap Finish ${order.kode_order}`}
                              className="w-5 h-5 rounded text-emerald-600 dark:text-emerald-400 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </td>

                        {/* Status Produksi & Progress Bar */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              order.status_produksi === 'Selesai'
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                : order.status_produksi === 'Antrian'
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                                : 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30'
                            }`}
                          >
                            {order.status_produksi}
                          </span>
                          <div className="w-16 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mx-auto mt-1.5 overflow-hidden">
                            <div
                              className="bg-blue-600 h-1.5 rounded-full transition-all"
                              style={{ width: `${order.progress_percent || 0}%` }}
                            />
                          </div>
                        </td>

                        {/* Aksi: Notes, Edit Modal, Delete */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            <Link
                              href={`/orders/${order.id}/notes`}
                              title="Editor Catatan & Spesifikasi"
                              className="p-2.5 sm:p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                              <FileText className="w-4 h-4" />
                            </Link>

                            {access.manageOrders && (
                            <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(order);
                                setEditModalOpen(true);
                              }}
                              title="Edit Data Pesanan"
                              className="p-2.5 sm:p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(order.id, order.kode_order)}
                              disabled={deletingId === order.id}
                              title="Hapus Pesanan"
                              className="p-2.5 sm:p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {loadError && !loading && (
                    <tr>
                      <td colSpan={12} className="py-12 text-center">
                        <p className="text-rose-600 dark:text-rose-400 font-semibold">{loadError}</p>
                        <button
                          type="button"
                          onClick={fetchOrders}
                          className="mt-3 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                        >
                          Coba Lagi
                        </button>
                      </td>
                    </tr>
                  )}

                  {loading && orders.length === 0 && (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-500 dark:text-slate-400">
                        Memuat data pesanan...
                      </td>
                    </tr>
                  )}

                  {orders.length === 0 && !loading && !loadError && (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-500 dark:text-slate-400">
                        Tidak ada data pesanan yang sesuai filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {sortedOrders.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-3">
                  <span>
                    Menampilkan {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedOrders.length)} dari {sortedOrders.length} pesanan
                  </span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    aria-label="Jumlah per halaman"
                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value={10}>10 / hal</option>
                    <option value={20}>20 / hal</option>
                    <option value={50}>50 / hal</option>
                  </select>
                  <select
                    value={`${sortBy}:${sortDir}`}
                    onChange={(e) => {
                      const [col, dir] = e.target.value.split(':') as [typeof sortBy, typeof sortDir];
                      setSortBy(col);
                      setSortDir(dir);
                      setCurrentPage(1);
                    }}
                    aria-label="Urutkan pesanan"
                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="tanggal_masuk:desc">Terbaru (Tgl Masuk)</option>
                    <option value="tanggal_masuk:asc">Terlama (Tgl Masuk)</option>
                    <option value="deadline:asc">Deadline Terdekat</option>
                    <option value="deadline:desc">Deadline Terjauh</option>
                    <option value="kode_order:asc">Kode Order (A-Z)</option>
                    <option value="kode_order:desc">Kode Order (Z-A)</option>
                    <option value="total_tagihan:desc">Total Tertinggi</option>
                    <option value="total_tagihan:asc">Total Terendah</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-semibold">
                    Hal {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Halaman berikutnya"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Modal Create Order */}
      <CreateOrderModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        meta={meta}
        onSuccess={() => {
          setCreateModalOpen(false);
          showToast('Pesanan berhasil dibuat.', 'success');
          fetchOrders();
        }}
      />

      {/* Modal Edit Order */}
      {selectedOrder && (
        <EditOrderModal
          isOpen={editModalOpen}
          onClose={() => {
            setEditModalOpen(false);
            setSelectedOrder(null);
          }}
          order={selectedOrder}
          meta={meta}
          onSuccess={(message?: string) => {
            setEditModalOpen(false);
            setSelectedOrder(null);
            showToast(message || 'Pesanan berhasil diperbarui.', 'success');
            fetchOrders();
          }}
        />
      )}
    </div>
  );
}

// Validasi bersama form create/edit pesanan
function validateOrderForm(f: {
  nama_team: string;
  tanggal_masuk?: string;
  deadline: string;
  qty_esti: number;
  total_tagihan: number;
  dp: number;
}): string {
  if (!f.nama_team.trim()) return 'Nama tim wajib diisi.';
  if (!Number.isFinite(f.qty_esti) || f.qty_esti < 1) return 'Estimasi qty minimal 1 pcs.';
  if (!Number.isFinite(f.total_tagihan) || f.total_tagihan < 0) return 'Total tagihan tidak boleh negatif.';
  if (!Number.isFinite(f.dp) || f.dp < 0) return 'Nominal DP tidak boleh negatif.';
  if (f.dp > f.total_tagihan) return 'Nominal DP tidak boleh melebihi total tagihan.';
  if (!f.deadline) return 'Deadline wajib diisi.';
  if (f.tanggal_masuk && f.deadline < f.tanggal_masuk) return 'Deadline tidak boleh lebih awal dari tanggal masuk.';
  return '';
}

function FormErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
      <span>{message}</span>
    </div>
  );
}

// Modal Create Form
function CreateOrderModal({
  isOpen,
  onClose,
  meta,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  meta: any;
  onSuccess: () => void;
}) {
  const buildInitialForm = () => ({
    customer_id: meta.customers?.[0] ? String(meta.customers[0].id) : '',
    nama_team: '',
    bahan: 'Dryfit',
    tanggal_masuk: localDateString(),
    deadline: '',
    package_id: meta.packages?.[0] ? String(meta.packages[0].id) : '',
    qty_esti: 12,
    total_tagihan: 1200000,
    dp: 500000,
    lokasi_produksi: 'Kantor Produksi',
    designer_id: '',
    operator_print_id: '',
    penjahit_id: '',
    qc_id: '',
    catatan: '',
  });

  const [formData, setFormData] = useState(buildInitialForm);
  const [submitting, setSubmitting] = useState(false);
  // Kunci sinkron: mencegah submit ganda dari klik beruntun sebelum state ter-render
  const submitLock = useRef(false);
  const [formError, setFormError] = useState('');

  // Isi default customer/paket hanya bila belum dipilih (jangan menimpa pilihan user saat data di-refresh)
  useEffect(() => {
    setFormData((p) => ({
      ...p,
      customer_id: p.customer_id || (meta.customers?.[0] ? String(meta.customers[0].id) : ''),
      package_id: p.package_id || (meta.packages?.[0] ? String(meta.packages[0].id) : ''),
    }));
  }, [meta]);

  // Reset form setiap kali modal dibuka ulang
  useEffect(() => {
    if (isOpen) {
      setFormData(buildInitialForm());
      setFormError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const validation = validateOrderForm(formData);
    if (validation) {
      setFormError(validation);
      return;
    }
    setFormError('');
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      await apiFetch('/api/orders', jsonInit('POST', formData));
      setFormData(buildInitialForm());
      onSuccess();
    } catch (err: any) {
      setFormError(err.message || 'Gagal menyimpan pesanan.');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Tambah Pesanan Produksi Baru" maxWidth="3xl">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <FormErrorBanner message={formError} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Pilih Customer *</label>
            <select
              required
              value={formData.customer_id}
              onChange={(e) => setFormData({ ...formData, customer_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="">Pilih Customer</option>
              {(meta.customers || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Nama Tim / Komunitas *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Real Madrid Club"
              value={formData.nama_team}
              onChange={(e) => setFormData({ ...formData, nama_team: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Paket Apparel *</label>
            <select
              required
              value={formData.package_id}
              onChange={(e) => setFormData({ ...formData, package_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="">Pilih Paket</option>
              {(meta.packages || []).map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Pilihan Bahan</label>
            <select
              value={formData.bahan}
              onChange={(e) => setFormData({ ...formData, bahan: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="Dryfit">Dryfit</option>
              <option value="Serena">Serena</option>
              <option value="Cotton Combed">Cotton Combed</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Estimasi Qty (Pcs) *</label>
            <input
              type="number"
              min="1"
              required
              value={formData.qty_esti}
              onChange={(e) => setFormData({ ...formData, qty_esti: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Tanggal Masuk *</label>
            <input
              type="date"
              required
              value={formData.tanggal_masuk}
              onChange={(e) => setFormData({ ...formData, tanggal_masuk: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Deadline Selesai *</label>
            <input
              type="date"
              required
              value={formData.deadline}
              onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Lokasi Produksi</label>
            <select
              value={formData.lokasi_produksi}
              onChange={(e) => setFormData({ ...formData, lokasi_produksi: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="Kantor Produksi">Kantor Produksi</option>
              <option value="Studio Desain">Studio Desain</option>
            </select>
          </div>
        </div>

        {/* Keuangan: Total & DP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Total Tagihan (Rp)</label>
            <input
              type="number"
              min="0"
              value={formData.total_tagihan}
              onChange={(e) => setFormData({ ...formData, total_tagihan: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Uang Muka / DP (Rp)</label>
            <input
              type="number"
              min="0"
              value={formData.dp}
              onChange={(e) => setFormData({ ...formData, dp: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Staff Assignment */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="font-bold text-slate-700 dark:text-slate-200 mb-2">Penugasan Staff Produksi</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Designer</label>
              <select
                value={formData.designer_id}
                onChange={(e) => setFormData({ ...formData, designer_id: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <option value="">Pilih Staff</option>
                {(meta.staffUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Operator Print</label>
              <select
                value={formData.operator_print_id}
                onChange={(e) => setFormData({ ...formData, operator_print_id: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <option value="">Pilih Staff</option>
                {(meta.staffUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Penjahit</label>
              <select
                value={formData.penjahit_id}
                onChange={(e) => setFormData({ ...formData, penjahit_id: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <option value="">Pilih Staff</option>
                {(meta.staffUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Quality Control</label>
              <select
                value={formData.qc_id}
                onChange={(e) => setFormData({ ...formData, qc_id: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <option value="">Pilih Staff</option>
                {(meta.staffUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Pesanan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// Modal Edit Form
function EditOrderModal({
  isOpen,
  onClose,
  order,
  meta,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  order: Order;
  meta: any;
  onSuccess: (message?: string) => void;
}) {
  const [formData, setFormData] = useState({
    nama_team: order.nama_team,
    bahan: order.bahan,
    deadline: order.deadline ? order.deadline.split('T')[0] : '',
    package_id: order.package_id ? String(order.package_id) : '',
    qty_esti: Number(order.qty_esti) || 0,
    total_tagihan: Number(order.total_tagihan) || 0,
    dp: Number(order.dp) || 0,
    lokasi_produksi: order.lokasi_produksi || 'Kantor Produksi',
    designer_id: order.designer_id ? String(order.designer_id) : '',
    operator_print_id: order.operator_print_id ? String(order.operator_print_id) : '',
    penjahit_id: order.penjahit_id ? String(order.penjahit_id) : '',
    qc_id: order.qc_id ? String(order.qc_id) : '',
    catatan: order.catatan || '',
  });

  const [submitting, setSubmitting] = useState(false);
  // Kunci sinkron: mencegah submit ganda dari klik beruntun sebelum state ter-render
  const submitLock = useRef(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const validation = validateOrderForm(formData);
    if (validation) {
      setFormError(validation);
      return;
    }
    setFormError('');
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      // `catatan` sengaja TIDAK dikirim: API hanya menulis catatan bila dikirim, sehingga catatan
      // yang diedit di halaman Notes tidak tertimpa nilai lama (lost update, BH-16)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { catatan, ...payload } = formData;
      const data = await apiFetch(`/api/orders/${order.id}`, jsonInit('PUT', payload));
      onSuccess(data?.message);
    } catch (err: any) {
      setFormError(err.message || 'Gagal memperbarui pesanan.');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Edit Pesanan ${order.kode_order}`} maxWidth="3xl">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <FormErrorBanner message={formError} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Nama Tim / Komunitas *</label>
            <input
              type="text"
              required
              value={formData.nama_team}
              onChange={(e) => setFormData({ ...formData, nama_team: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Paket Apparel *</label>
            <select
              required
              value={formData.package_id}
              onChange={(e) => setFormData({ ...formData, package_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              {(meta.packages || []).map((p: any) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Bahan</label>
            <select
              value={formData.bahan}
              onChange={(e) => setFormData({ ...formData, bahan: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="Dryfit">Dryfit</option>
              <option value="Serena">Serena</option>
              <option value="Cotton Combed">Cotton Combed</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Deadline *</label>
            <input
              type="date"
              required
              value={formData.deadline}
              onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Estimasi Qty (Pcs) *</label>
            <input
              type="number"
              min="1"
              required
              value={formData.qty_esti}
              onChange={(e) => setFormData({ ...formData, qty_esti: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Lokasi Produksi</label>
            <select
              value={formData.lokasi_produksi}
              onChange={(e) => setFormData({ ...formData, lokasi_produksi: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            >
              <option value="Kantor Produksi">Kantor Produksi</option>
              <option value="Studio Desain">Studio Desain</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Total Tagihan (Rp)</label>
            <input
              type="number"
              min="0"
              value={formData.total_tagihan}
              onChange={(e) => setFormData({ ...formData, total_tagihan: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">DP (Rp)</label>
            <input
              type="number"
              min="0"
              value={formData.dp}
              onChange={(e) => setFormData({ ...formData, dp: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold">
            Batal
          </button>
          <button type="submit" disabled={submitting} className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold disabled:opacity-50">
            {submitting ? 'Memperbarui...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

