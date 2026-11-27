'use client';

import React, { useState, useEffect, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import { 
  Settings, 
  ShieldCheck, 
  Briefcase, 
  Building2, 
  MapPin, 
  Clock, 
  Plus, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  Check 
} from 'lucide-react';

import { apiFetch, jsonInit, roleAccess } from '@/components/apiClient';
import { useSessionUser } from '@/components/useSessionUser';

type TabType = 'roles' | 'positions' | 'departments' | 'offices' | 'shifts';

const ENDPOINTS: Record<TabType, string> = {
  roles: '/api/settings/roles',
  positions: '/api/settings/positions',
  departments: '/api/settings/departments',
  offices: '/api/settings/offices',
  shifts: '/api/settings/work-shifts',
};

const isActiveFlag = (v: unknown) => v === undefined || v === null || v === true || v === 1 || v === '1';

function StatusBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
      Aktif
    </span>
  ) : (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
      Nonaktif
    </span>
  );
}

function EmptyRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-8 text-center text-slate-500 dark:text-slate-400">
        Belum ada data. Klik &quot;Tambah Data&quot; untuk menambahkan.
      </td>
    </tr>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('roles');
  const { user } = useSessionUser();
  const access = roleAccess(user?.role_name);
  // Master role hanya boleh dikelola Super Admin/Owner; tab lain oleh SA/Owner/Admin
  const canWrite = activeTab === 'roles' ? access.manageRoles : access.settings;
  const [submitting, setSubmitting] = useState(false);
  // Kunci sinkron: mencegah submit ganda dari klik beruntun sebelum state ter-render
  const submitLock = useRef(false);
  const [formError, setFormError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Data lists
  const [roles, setRoles] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);

  // Generic form state
  const [formData, setFormData] = useState<any>({});

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = async () => {
    setLoading(true);
    // allSettled: satu endpoint gagal tidak mengosongkan tab lain
    const keys: TabType[] = ['roles', 'positions', 'departments', 'offices', 'shifts'];
    const results = await Promise.allSettled(keys.map((k) => apiFetch(ENDPOINTS[k])));
    const setters = [setRoles, setPositions, setDepartments, setOffices, setShifts];
    const failed: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') setters[i](r.value.data || []);
      else failed.push(r.reason?.message || keys[i]);
    });
    if (failed.length) showToast(`Sebagian data gagal dimuat: ${failed[0]}`, 'error');
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingItem(null);
    if (activeTab === 'roles') {
      setFormData({ name: '', description: '', is_active: true });
    } else if (activeTab === 'positions') {
      setFormData({ name: '', description: '', is_active: true });
    } else if (activeTab === 'departments') {
      setFormData({ name: '', description: '', is_active: true });
    } else if (activeTab === 'offices') {
      setFormData({
        name: '',
        address: '',
        latitude: -6.2,
        longitude: 106.816666,
        radius_meter: 100,
        is_active: true,
      });
    } else if (activeTab === 'shifts') {
      setFormData({
        name: '',
        start_time: '08:00',
        end_time: '17:00',
        late_tolerance_minutes: 15,
        is_active: true,
      });
    }
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setEditingItem(item);
    setFormData({
      ...item,
      is_active: isActiveFlag(item.is_active),
      start_time: item.start_time ? String(item.start_time).slice(0, 5) : item.start_time,
      end_time: item.end_time ? String(item.end_time).slice(0, 5) : item.end_time,
    });
    setFormError('');
    setModalOpen(true);
  };

  const validateForm = (): string => {
    if (!String(formData.name || '').trim()) return 'Nama wajib diisi.';
    if (activeTab === 'offices') {
      const lat = Number(formData.latitude);
      const lng = Number(formData.longitude);
      if (formData.latitude === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) return 'Latitude harus angka antara -90 dan 90.';
      if (formData.longitude === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) return 'Longitude harus angka antara -180 dan 180.';
      const r = Number(formData.radius_meter);
      if (!Number.isInteger(r) || r < 10) return 'Radius minimal 10 meter (bilangan bulat).';
    }
    if (activeTab === 'shifts') {
      const tol = Number(formData.late_tolerance_minutes);
      if (!Number.isInteger(tol) || tol < 0) return 'Toleransi keterlambatan harus bilangan bulat >= 0 (0 = tanpa toleransi).';
      if (!formData.start_time || !formData.end_time) return 'Jam mulai dan jam selesai wajib diisi.';
    }
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const err = validateForm();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const method = editingItem ? 'PUT' : 'POST';
      const payload = { ...formData, is_active: isActiveFlag(formData.is_active) };
      const body = editingItem ? { ...payload, id: editingItem.id } : payload;
      const data = await apiFetch(ENDPOINTS[activeTab], jsonInit(method, body));
      showToast(data.message || 'Berhasil disimpan', 'success');
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      setFormError(err.message || 'Gagal menyimpan perubahan');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    if (deletingId !== null) return;
    if (!confirm(`Hapus data "${name}"? Tindakan ini tidak dapat dibatalkan.`)) return;

    setDeletingId(id);
    try {
      const data = await apiFetch(`${ENDPOINTS[activeTab]}?id=${id}`, { method: 'DELETE' });
      showToast(data.message || 'Berhasil dihapus', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const tabs: { key: TabType; label: string; icon: any }[] = [
    { key: 'roles', label: 'Hak Akses / Roles', icon: ShieldCheck },
    { key: 'positions', label: 'Jabatan / Posisi', icon: Briefcase },
    { key: 'departments', label: 'Departemen / Divisi', icon: Building2 },
    { key: 'offices', label: 'Kantor & Radius GPS', icon: MapPin },
    { key: 'shifts', label: 'Jadwal Shift Kerja', icon: Clock },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Super Admin" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Master Data & Pengaturan Sistem"
          subtitle="Konfigurasi role RBAC, master jabatan, divisi produksi, geolokasi kantor, dan shift absensi"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-7xl w-full mx-auto space-y-6">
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

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  type="button"
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  aria-pressed={isActive}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Action Header for Active Tab */}
          <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">
                Kelola Data {tabs.find((t) => t.key === activeTab)?.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Konfigurasi entitas master untuk relasi pegawai, hak akses, dan operasional workshop.
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              disabled={!canWrite}
              title={canWrite ? undefined : 'Role Anda tidak memiliki izin mengubah data ini'}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/20 flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Data</span>
            </button>
          </div>

          {/* Content Area */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">Memuat data master...</div>
            ) : (
              <div className="overflow-x-auto">
                {activeTab === 'roles' && (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Nama Role</th>
                        <th className="py-3 px-4">Deskripsi</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {roles.length === 0 && <EmptyRow colSpan={4} />}
                      {roles.map((r) => {
                        const isSystemRole = ['super admin', 'owner', 'admin', 'karyawan', 'customer', 'finance'].includes(
                          (r.name || '').trim().toLowerCase()
                        );
                        return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{r.name}</td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{r.description || '-'}</td>
                          <td className="py-3 px-4">
                            <StatusBadge active={isActiveFlag(r.is_active)} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" disabled={!canWrite} aria-label={`Edit ${r.name}`} onClick={() => openEditModal(r)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {!isSystemRole && (
                                <button type="button" disabled={!canWrite || deletingId === r.id} aria-label={`Hapus ${r.name}`} onClick={() => handleDelete(r.id, r.name)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {activeTab === 'positions' && (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Nama Jabatan</th>
                        <th className="py-3 px-4">Keterangan</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {positions.length === 0 && <EmptyRow colSpan={3} />}
                      {positions.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{p.name}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.description || '-'}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" disabled={!canWrite} aria-label={`Edit ${p.name}`} onClick={() => openEditModal(p)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" disabled={!canWrite || deletingId === p.id} aria-label={`Hapus ${p.name}`} onClick={() => handleDelete(p.id, p.name)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeTab === 'departments' && (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Nama Departemen</th>
                        <th className="py-3 px-4">Keterangan</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {departments.length === 0 && <EmptyRow colSpan={3} />}
                      {departments.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{d.name}</td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{d.description || '-'}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" disabled={!canWrite} aria-label={`Edit ${d.name}`} onClick={() => openEditModal(d)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" disabled={!canWrite || deletingId === d.id} aria-label={`Hapus ${d.name}`} onClick={() => handleDelete(d.id, d.name)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeTab === 'offices' && (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Nama Kantor</th>
                        <th className="py-3 px-4">Alamat</th>
                        <th className="py-3 px-4">Koordinat GPS</th>
                        <th className="py-3 px-4">Radius Absen</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {offices.length === 0 && <EmptyRow colSpan={5} />}
                      {offices.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{o.name}</td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{o.address || '-'}</td>
                          <td className="py-3 px-4 font-mono text-[11px] text-blue-700 dark:text-blue-300">
                            {o.latitude}, {o.longitude}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-300">{o.radius_meter ?? 100} meter</span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" disabled={!canWrite} aria-label={`Edit ${o.name}`} onClick={() => openEditModal(o)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" disabled={!canWrite || deletingId === o.id} aria-label={`Hapus ${o.name}`} onClick={() => handleDelete(o.id, o.name)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeTab === 'shifts' && (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Nama Shift</th>
                        <th className="py-3 px-4">Jam Mulai</th>
                        <th className="py-3 px-4">Jam Selesai</th>
                        <th className="py-3 px-4">Toleransi Keterlambatan</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {shifts.length === 0 && <EmptyRow colSpan={5} />}
                      {shifts.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{s.name}</td>
                          <td className="py-3 px-4 font-bold text-blue-700 dark:text-blue-300">{s.start_time?.slice(0, 5)} WIB</td>
                          <td className="py-3 px-4 font-bold text-blue-700 dark:text-blue-300">{s.end_time?.slice(0, 5)} WIB</td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-amber-700 dark:text-amber-300">{s.late_tolerance_minutes ?? 0} Menit</span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" disabled={!canWrite} aria-label={`Edit ${s.name}`} onClick={() => openEditModal(s)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" disabled={!canWrite || deletingId === s.id} aria-label={`Hapus ${s.name}`} onClick={() => handleDelete(s.id, s.name)} className="p-2.5 sm:p-1.5 disabled:opacity-40 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>

          {/* Generic Modal CRUD */}
          <Modal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            title={editingItem ? `Edit Data: ${editingItem.name || ''}` : `Tambah ${tabs.find((t) => t.key === activeTab)?.label}`}
            size="md"
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Nama *</label>
                <input
                  type="text"
                  required
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  placeholder="Nama entitas"
                />
              </div>

              {activeTab === 'roles' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Deskripsi Hak Akses</label>
                  <input
                    type="text"
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Contoh: Akses checklist produksi dan absensi"
                  />
                </div>
              )}

              {activeTab === 'positions' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Keterangan Jabatan</label>
                  <input
                    type="text"
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Contoh: Operator mesin print sublimasi"
                  />
                </div>
              )}

              {activeTab === 'departments' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Keterangan Divisi</label>
                  <input
                    type="text"
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Keterangan divisi"
                  />
                </div>
              )}

              {activeTab === 'offices' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Alamat Kantor / Workshop</label>
                    <textarea
                      rows={2}
                      value={formData.address || ''}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Latitude *</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={formData.latitude ?? ''}
                        onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Longitude *</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={formData.longitude ?? ''}
                        onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Radius Toleransi Geofence (Meter)</label>
                    <input
                      type="number"
                      min={10}
                      step={1}
                      value={formData.radius_meter ?? ''}
                      onChange={(e) => setFormData({ ...formData, radius_meter: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
                    />
                  </div>
                </>
              )}

              {activeTab === 'shifts' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Jam Mulai *</label>
                      <input
                        type="time"
                        required
                        value={formData.start_time || '08:00'}
                        onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Jam Selesai *</label>
                      <input
                        type="time"
                        required
                        value={formData.end_time || '17:00'}
                        onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Toleransi Keterlambatan (Menit)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={formData.late_tolerance_minutes ?? ''}
                      onChange={(e) => setFormData({ ...formData, late_tolerance_minutes: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
                    />
                  </div>
                </>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActiveFlag(formData.is_active)}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                />
                Aktif
              </label>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </Modal>
        </main>
      </div>
    </div>
  );
}

