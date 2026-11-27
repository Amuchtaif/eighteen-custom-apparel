'use client';

import React, { useState, useEffect, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import ScrollHint from '@/components/ScrollHint';
import { 
  Users, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  Phone, 
  Mail, 
  Building2, 
  Clock, 
  ShieldCheck, 
  BadgeCheck 
} from 'lucide-react';
import { apiFetch, jsonInit, roleAccess } from '@/components/apiClient';
import { useSessionUser } from '@/components/useSessionUser';

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const { user } = useSessionUser();
  const canManage = roleAccess(user?.role_name).manageEmployees;
  const [submitting, setSubmitting] = useState(false);
  // Kunci sinkron: mencegah submit ganda dari klik beruntun sebelum state ter-render
  const submitLock = useRef(false);
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Dropdown options
  const [roles, setRoles] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [workShifts, setWorkShifts] = useState<any[]>([]);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<any | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role_id: '',
    position_id: '',
    department_id: '',
    office_id: '',
    work_shift_id: '',
    status: 'active',
  });

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchEmployees = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiFetch('/api/employees');
      setEmployees(data.data || []);
    } catch (err: any) {
      setLoadError(err.message || 'Gagal memuat data karyawan');
    } finally {
      setLoading(false);
    }
  };

  const fetchDropdowns = async () => {
    // allSettled: satu master data gagal (mis. 403) tidak mengosongkan dropdown lainnya
    const results = await Promise.allSettled([
      apiFetch('/api/settings/roles'),
      apiFetch('/api/settings/positions'),
      apiFetch('/api/settings/departments'),
      apiFetch('/api/settings/offices'),
      apiFetch('/api/settings/work-shifts'),
    ]);
    const setters = [setRoles, setPositions, setDepartments, setOffices, setWorkShifts];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') setters[i](r.value.data || []);
    });
  };

  useEffect(() => {
    fetchEmployees();
    fetchDropdowns();
  }, []);

  const openCreateModal = () => {
    setEditingEmp(null);
    setFormData({
      name: '',
      email: '',
      phone: '',
      password: '',
      role_id: '',
      position_id: '',
      department_id: '',
      office_id: '',
      work_shift_id: '',
      status: 'active',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (emp: any) => {
    setEditingEmp(emp);
    setFormData({
      name: emp.name || '',
      email: emp.email || '',
      phone: emp.phone || '',
      password: '',
      role_id: emp.role_id ? String(emp.role_id) : '',
      position_id: emp.position_id ? String(emp.position_id) : '',
      department_id: emp.department_id ? String(emp.department_id) : '',
      office_id: emp.office_id ? String(emp.office_id) : '',
      work_shift_id: emp.work_shift_id ? String(emp.work_shift_id) : '',
      status: emp.status || 'active',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.role_id) {
      setFormError('Role wajib dipilih.');
      return;
    }
    if (formData.password && formData.password.length < 8) {
      setFormError('Password minimal 8 karakter.');
      return;
    }
    setFormError('');
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const url = editingEmp ? `/api/employees/${editingEmp.id}` : '/api/employees';
      const method = editingEmp ? 'PUT' : 'POST';
      // Dropdown opsional yang kosong dikirim sebagai null (bukan '' yang memicu error FK)
      const toId = (v: string) => (v ? Number(v) : null);
      const payload = {
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        role_id: toId(formData.role_id),
        position_id: toId(formData.position_id),
        department_id: toId(formData.department_id),
        office_id: toId(formData.office_id),
        work_shift_id: toId(formData.work_shift_id),
      };

      const data = await apiFetch(url, jsonInit(method, payload));
      showToast(data.message || 'Data karyawan tersimpan.', 'success');
      setModalOpen(false);
      fetchEmployees();
    } catch (err: any) {
      setFormError(err.message || 'Gagal menyimpan data');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const handleDelete = async (empId: number, name: string) => {
    if (processingId !== null) return;
    if (!confirm(`Nonaktifkan karyawan ${name}? Karyawan tidak akan bisa login & absen.`)) return;

    setProcessingId(empId);
    try {
      const data = await apiFetch(`/api/employees/${empId}`, { method: 'DELETE' });
      showToast(data.message || 'Karyawan dinonaktifkan.', 'success');
      fetchEmployees();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const filtered = employees.filter((e) => {
    const q = search.toLowerCase();
    return (
      e.name?.toLowerCase().includes(q) ||
      e.employee_code?.toLowerCase().includes(q) ||
      e.email?.toLowerCase().includes(q) ||
      e.position_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="HRD Manager" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title="Manajemen Karyawan & SDM"
          subtitle="Data staf operasional, divisi produksi, penugasan shift kerja, dan kantor cabang"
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

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama, NIP/Kode, email, atau jabatan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              />
            </div>

            {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/20"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Karyawan Baru</span>
            </button>
            )}
          </div>

          {/* Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <ScrollHint />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3.5 px-4">Karyawan</th>
                    <th className="py-3.5 px-4">Kontak</th>
                    <th className="py-3.5 px-4">Role & Jabatan</th>
                    <th className="py-3.5 px-4">Divisi & Kantor</th>
                    <th className="py-3.5 px-4">Shift Kerja</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        Memuat data karyawan...
                      </td>
                    </tr>
                  ) : loadError ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center">
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">{loadError}</span>
                        <button type="button" onClick={fetchEmployees} className="ml-2 font-bold text-blue-600 dark:text-blue-400 hover:underline">
                          Coba lagi
                        </button>
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        Tidak ada data karyawan yang ditemukan.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-black text-slate-900 dark:text-white">{emp.name}</div>
                          <div className="text-[11px] font-mono text-blue-600 dark:text-blue-400">{emp.employee_code}</div>
                        </td>
                        <td className="py-3.5 px-4 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <Mail className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                            <span>{emp.email}</span>
                          </div>
                          {emp.phone && (
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                              <Phone className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                              <span>{emp.phone}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 font-bold text-[11px] border border-blue-200 dark:border-blue-500/30">
                            <ShieldCheck className="w-3 h-3" />
                            {emp.role_name || 'Staff'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{emp.position_name || '-'}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{emp.department_name || '-'}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                            <span>{emp.office_name || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                            <Clock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                            <span>{emp.shift_name || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              emp.status === 'active'
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {emp.status === 'active' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {canManage ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(emp)}
                                aria-label={`Edit ${emp.name}`}
                                className="p-2.5 sm:p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/20 rounded-lg transition"
                                title="Edit Karyawan"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {emp.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(emp.id, emp.name)}
                                  disabled={processingId === emp.id}
                                  aria-label={`Nonaktifkan ${emp.name}`}
                                  className="p-2.5 sm:p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/20 rounded-lg transition disabled:opacity-50"
                                  title="Nonaktifkan Karyawan"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">Lihat saja</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Modal Form Create / Edit */}
          <Modal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            title={editingEmp ? `Edit Karyawan: ${editingEmp.name}` : 'Tambah Karyawan Baru'}
            size="lg"
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Nama lengkap staf"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Email Login *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="email@eighteencustom.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">No. WhatsApp / HP</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="08123456789"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {editingEmp ? 'Password (kosongkan jika tidak diubah)' : 'Password Akun *'}
                  </label>
                  <input
                    type="password"
                    required={!editingEmp}
                    minLength={8}
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Minimal 8 karakter"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Hak Akses / Role *</label>
                  <select
                    required
                    value={formData.role_id}
                    onChange={(e) => setFormData({ ...formData, role_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Pilih Role</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Jabatan / Posisi</label>
                  <select
                    value={formData.position_id}
                    onChange={(e) => setFormData({ ...formData, position_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Pilih Posisi</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Divisi / Departemen</label>
                  <select
                    value={formData.department_id}
                    onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Pilih Departemen</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Lokasi Kantor / Workshop</label>
                  <select
                    value={formData.office_id}
                    onChange={(e) => setFormData({ ...formData, office_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Pilih Kantor</option>
                    {offices.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Jadwal Shift Kerja</label>
                  <select
                    value={formData.work_shift_id}
                    onChange={(e) => setFormData({ ...formData, work_shift_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Pilih Shift</option>
                    {workShifts.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.start_time?.slice(0, 5)} - {w.end_time?.slice(0, 5)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Status Karyawan</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>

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
                  {submitting ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </Modal>
        </main>
      </div>
    </div>
  );
}

