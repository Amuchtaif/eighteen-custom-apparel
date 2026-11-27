'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import ScrollHint from '@/components/ScrollHint';
import { 
  Clock, 
  Search, 
  Calendar, 
  MapPin, 
  CheckCircle2, 
  AlertTriangle, 
  User, 
  Camera, 
  Filter, 
  RefreshCw 
} from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { apiFetch, formatTimeId } from '@/components/apiClient';

const STATUS_BADGE: Record<string, string> = {
  Hadir: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30',
  Terlambat: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30',
  Izin: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30',
  Sakit: 'bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30',
  Alpha: 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30',
};

/** Hanya URL gambar / data URI yang valid yang boleh dipakai sebagai <img src> */
function isImageSource(v?: string | null): boolean {
  return !!v && (/^data:image\//.test(v) || /^https?:\/\//.test(v) || v.startsWith('/'));
}

export default function AttendancesPage() {
  const [attendances, setAttendances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  const [appliedSearch, setAppliedSearch] = useState('');
  const [loadError, setLoadError] = useState('');

  const fetchAttendances = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (appliedSearch) params.append('search', appliedSearch);
      if (dateFilter) params.append('date', dateFilter);

      const data = await apiFetch(`/api/attendances?${params.toString()}`);
      setAttendances(data.data || []);
    } catch (e: any) {
      setLoadError(e.message || 'Gagal memuat data absensi.');
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, dateFilter]);

  useEffect(() => {
    fetchAttendances();
  }, [fetchAttendances]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (q === appliedSearch) fetchAttendances();
    else setAppliedSearch(q);
  };

  // Status mengikuti enum DB: Hadir | Terlambat | Izin | Sakit | Alpha
  const statusOf = (a: any): string => a.attendance_status || a.status || '';
  const totalRecords = attendances.length;
  const onTimeCount = attendances.filter((a) => statusOf(a) === 'Hadir').length;
  const lateCount = attendances.filter((a) => statusOf(a) === 'Terlambat').length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="HRD Manager" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Rekap Absensi & Kehadiran"
          subtitle="Monitoring kehadiran staf, validasi GPS radius kantor, dan bukti foto selfie"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-7xl w-full mx-auto space-y-6">
          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Kehadiran Tercatat</div>
                <div className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-1">{totalRecords} Log</div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Tepat Waktu</div>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{onTimeCount} Log</div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Terlambat</div>
                <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{lateCount} Log</div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 max-w-lg">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama atau NIP staf..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                Cari
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
                <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                />
                {dateFilter && (
                  <button
                    type="button"
                    aria-label="Hapus filter tanggal"
                    onClick={() => setDateFilter('')}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold ml-1"
                  >
                    ×
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={fetchAttendances}
                disabled={loading}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                title="Muat ulang"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <ScrollHint />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3.5 px-4">Karyawan</th>
                    <th className="py-3.5 px-4">Shift & Kantor</th>
                    <th className="py-3.5 px-4">Jam Masuk</th>
                    <th className="py-3.5 px-4">Jam Pulang</th>
                    <th className="py-3.5 px-4">Jarak GPS</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-center">Foto Selfie</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        Memuat data absensi...
                      </td>
                    </tr>
                  ) : loadError ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center">
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">{loadError}</span>
                        <button type="button" onClick={fetchAttendances} className="ml-2 font-bold text-blue-600 dark:text-blue-400 hover:underline">
                          Coba lagi
                        </button>
                      </td>
                    </tr>
                  ) : attendances.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        Tidak ada catatan absensi yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    attendances.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-black text-slate-900 dark:text-white">{item.employee_name}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{item.employee_code}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{item.shift_name || '-'}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                            <span>{item.office_name || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.check_in_time ? formatTimeId(item.check_in_time) : '-'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.check_in_time ? formatDate(item.check_in_time) : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.check_out_time ? formatTimeId(item.check_out_time) : '-'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.check_out_time ? formatDate(item.check_out_time) : 'Belum absen keluar'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {item.distance_meters !== null && item.distance_meters !== undefined ? (
                            <span
                              className={`font-semibold ${
                                Number(item.distance_meters) <= 100 ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {Math.round(Number(item.distance_meters))} m
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
                              STATUS_BADGE[statusOf(item)] ||
                              'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {statusOf(item) === 'Hadir' ? 'Tepat Waktu' : statusOf(item) || '-'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {isImageSource(item.check_in_photo) ? (
                            <button
                              type="button"
                              onClick={() => setSelectedPhoto(item.check_in_photo)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[11px] font-bold hover:bg-blue-100 dark:hover:bg-blue-500/30 transition border border-blue-200 dark:border-blue-500/30"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </button>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400 text-[11px]">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Photo Modal */}
          {selectedPhoto && (
            <Modal
              isOpen={Boolean(selectedPhoto)}
              onClose={() => setSelectedPhoto(null)}
              title="Foto Bukti Absensi Selfie"
              size="md"
            >
              <div className="flex flex-col items-center justify-center space-y-4">
                <img
                  src={selectedPhoto}
                  alt="Bukti Kehadiran"
                  className="rounded-2xl max-h-[420px] w-auto border border-slate-200 dark:border-slate-800 object-cover shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setSelectedPhoto(null)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Tutup
                </button>
              </div>
            </Modal>
          )}
        </main>
      </div>
    </div>
  );
}

