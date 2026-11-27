'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import { Clock, CheckCircle2, AlertCircle, LogOut, Navigation, RefreshCw, Sparkles } from 'lucide-react';
import { apiFetch, jsonInit, formatDateTimeId, formatTimeId } from '@/components/apiClient';
import { useSessionUser } from '@/components/useSessionUser';

type GeoState = 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

const GEO_MESSAGES: Record<GeoState, string> = {
  idle: 'Harap izinkan akses lokasi browser.',
  locating: 'Mencari koordinat GPS...',
  ready: '',
  denied:
    'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini di pengaturan browser (ikon gembok di address bar), lalu tekan "Perbarui Lokasi".',
  unavailable: 'Sinyal GPS tidak tersedia. Pastikan GPS/Location perangkat aktif lalu coba lagi.',
  timeout: 'Waktu pencarian lokasi habis. Pindah ke area terbuka / dekat jendela lalu coba lagi.',
  unsupported: 'Perangkat atau browser Anda tidak mendukung geolokasi GPS.',
};

export default function EmployeeDashboardPage() {
  const { user: sessionUser } = useSessionUser();
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [geoState, setGeoState] = useState<GeoState>('idle');
  const [loadingAction, setLoadingAction] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [recentAttendances, setRecentAttendances] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const watchIdRef = useRef<number | null>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      // ?mine=1 → hanya riwayat absensi milik user yang login
      const data = await apiFetch('/api/attendances?mine=1');
      setRecentAttendances((data.data || []).slice(0, 5));
    } catch (e: any) {
      setHistoryError(e.message || 'Gagal memuat riwayat absensi.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const handleGeoError = (err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) setGeoState('denied');
    else if (err.code === err.TIMEOUT) setGeoState('timeout');
    else setGeoState('unavailable');
  };

  const handleGeoSuccess = (pos: GeolocationPosition) => {
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
    setGeoState('ready');
  };

  // Pantau posisi secara terus-menerus agar koordinat tidak basi bila halaman dibiarkan terbuka
  const startWatching = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoState('unsupported');
      return;
    }
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    setGeoState((s) => (s === 'ready' ? s : 'locating'));
    watchIdRef.current = navigator.geolocation.watchPosition(handleGeoSuccess, handleGeoError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000,
    });
  }, []);

  useEffect(() => {
    loadHistory();
    startWatching();
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [loadHistory, startWatching]);

  // Ambil posisi segar tepat sebelum absen (maks 10 detik)
  const getFreshPosition = () =>
    new Promise<{ lat: number; lng: number; accuracy: number }>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error(GEO_MESSAGES.unsupported));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handleGeoSuccess(pos);
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
        },
        (err) => {
          handleGeoError(err);
          reject(
            new Error(
              err.code === err.PERMISSION_DENIED
                ? GEO_MESSAGES.denied
                : err.code === err.TIMEOUT
                ? GEO_MESSAGES.timeout
                : GEO_MESSAGES.unavailable
            )
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    });

  const handleClock = async (action: 'check_in' | 'check_out') => {
    if (loadingAction) return;
    setLoadingAction(true);
    setMessage(null);

    try {
      let position = coords;
      try {
        position = await getFreshPosition();
      } catch (geoErr) {
        if (!position) throw geoErr;
        // fallback ke posisi terakhir dari watchPosition bila pembacaan ulang gagal
      }
      if (!position) throw new Error('Koordinat GPS belum tersedia.');

      const data = await apiFetch(
        '/api/attendance/clock',
        jsonInit('POST', {
          latitude: position.lat,
          longitude: position.lng,
          action,
          notes: 'Absen via Employee Web Portal',
        })
      );

      setMessage({ text: data.message || 'Absensi berhasil dicatat.', type: 'success' });
      loadHistory();
    } catch (err: any) {
      setMessage({ text: err.message || 'Gagal melakukan absensi.', type: 'error' });
    } finally {
      setLoadingAction(false);
    }
  };

  const latestShift = recentAttendances.find((a) => a.shift_name)?.shift_name;
  const geoMessage = geoState === 'ready' ? '' : GEO_MESSAGES[geoState];
  const accuracyLabel =
    coords && coords.accuracy <= 30 ? 'Akurat' : coords && coords.accuracy <= 100 ? 'Cukup Akurat' : 'Kurang Akurat';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar title="Portal Karyawan" subtitle="Dashboard kehadiran berbasis GPS & shift kerja" />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-4xl w-full mx-auto space-y-6">
          {/* Welcome Card */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-blue-600/20 relative overflow-hidden">
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-bold mb-3">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                {latestShift ? `Shift: ${latestShift}` : 'Absensi sesuai jadwal shift Anda'}
              </span>
              <h1 className="text-xl sm:text-2xl font-black break-words">Halo, {sessionUser?.name || 'Karyawan'}!</h1>
              <p className="text-xs text-blue-100 mt-1 max-w-lg">
                Lakukan validasi absensi harian menggunakan GPS. Pastikan Anda berada dalam radius kantor Eighteen.
              </p>
            </div>
          </div>

          {/* Feedback Message */}
          {message && (
            <div
              role={message.type === 'error' ? 'alert' : 'status'}
              className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-3 animate-fadeIn ${
                message.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {/* Clock In / Out Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-8 shadow-sm">
            <h2 className="text-base font-black text-slate-800 dark:text-slate-100 mb-2">Presensi Kehadiran Hari Ini</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">Validasi posisi lokasi saat ini terhadap geofencing kantor.</p>

            {/* GPS Status Indicator */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 flex-shrink-0 rounded-xl flex items-center justify-center ${
                    coords
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <Navigation className={`w-5 h-5 ${geoState === 'locating' ? 'animate-pulse' : ''}`} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {coords ? 'Sinyal GPS Terkoneksi' : geoState === 'locating' ? 'Mencari Koordinat GPS...' : 'Lokasi Belum Tersedia'}
                  </h4>
                  <p className={`text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words ${coords ? 'font-mono tabular-nums' : ''}`}>
                    {coords ? `Lat: ${coords.lat.toFixed(6)}, Lng: ${coords.lng.toFixed(6)} (±${coords.accuracy} m)` : geoMessage}
                  </p>
                  {coords && geoMessage && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">{geoMessage}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {coords && (
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      coords.accuracy <= 100
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                    }`}
                  >
                    {accuracyLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={startWatching}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Perbarui Lokasi
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => handleClock('check_in')}
                disabled={loadingAction || !coords}
                className="py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition shadow-lg shadow-blue-600/30 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Clock className="w-5 h-5" />
                <span>{loadingAction ? 'Memproses...' : 'Absen Masuk'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleClock('check_out')}
                disabled={loadingAction || !coords}
                className="py-4 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold text-sm transition shadow-lg shadow-slate-800/30 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <LogOut className="w-5 h-5 text-amber-400" />
                <span>{loadingAction ? 'Memproses...' : 'Absen Keluar'}</span>
              </button>
            </div>
          </div>

          {/* Recent Attendance Logs (milik user sendiri) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-8 shadow-sm">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 mb-4">Riwayat Kehadiran Saya</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                    <th className="pb-3">Jam Masuk</th>
                    <th className="pb-3 text-center">Status</th>
                    <th className="pb-3 text-center">Jarak Masuk</th>
                    <th className="pb-3 text-center">Jam Keluar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historyLoading && recentAttendances.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        Memuat riwayat absensi...
                      </td>
                    </tr>
                  ) : historyError ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center">
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">{historyError}</span>
                        <button type="button" onClick={loadHistory} className="ml-2 font-bold text-blue-600 dark:text-blue-400 hover:underline">
                          Coba lagi
                        </button>
                      </td>
                    </tr>
                  ) : recentAttendances.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        Belum ada riwayat absensi.
                      </td>
                    </tr>
                  ) : (
                    recentAttendances.map((item) => {
                      const status = item.attendance_status || item.status;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            {formatDateTimeId(item.check_in_time)}
                          </td>
                          <td className="py-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${
                                status === 'Hadir'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                              }`}
                            >
                              {status || '-'}
                            </span>
                          </td>
                          <td className="py-3 text-center tabular-nums text-slate-600 dark:text-slate-300">
                            {item.check_in_distance !== null && item.check_in_distance !== undefined
                              ? `${Math.round(Number(item.check_in_distance))} m`
                              : '-'}
                          </td>
                          <td className="py-3 text-center font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {item.check_out_time ? formatTimeId(item.check_out_time) : 'Belum absen keluar'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
