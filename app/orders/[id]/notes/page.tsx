'use client';

import React, { useState, useEffect } from 'react';
import { apiFetch, jsonInit } from '@/components/apiClient';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import TipTapEditor from '@/components/TipTapEditor';
import { ArrowLeft, Save, Sparkles, CheckCircle2, AlertCircle, FileText, Printer } from 'lucide-react';

export default function OrderNotesPage() {
  const params = useParams();
  const orderId = params?.id as string;

  const [orderInfo, setOrderInfo] = useState<{ kode_order?: string; nama_team?: string }>({});
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState('');
  const [savedContent, setSavedContent] = useState<string>('');
  const isDirty = !loading && !notFound && content !== savedContent;

  // Peringatkan user bila meninggalkan halaman dengan perubahan yang belum disimpan
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!orderId) return;

    const fetchNotes = async () => {
      setLoading(true);
      setNotFound('');
      try {
        const data = await apiFetch(`/api/orders/${orderId}/notes`);
        setOrderInfo({ kode_order: data.kode_order, nama_team: data.nama_team });
        setContent(data.notes_html || '');
        setSavedContent(data.notes_html || '');
      } catch (err: any) {
        if (err.status === 404 || err.status === 400) {
          setNotFound(err.message || 'Pesanan tidak ditemukan.');
        } else {
          setNotFound(err.message || 'Gagal memuat catatan.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchNotes();
  }, [orderId]);

  const handleSave = async () => {
    if (saving || notFound) return;
    setSaving(true);
    try {
      const contentToSave = content;
      const data = await apiFetch(`/api/orders/${orderId}/notes`, jsonInit('PUT', { notes_html: contentToSave }));
      setSavedContent(contentToSave);
      showToast(data.message || 'Catatan spesifikasi berhasil disimpan!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan catatan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInsertTemplate = () => {
    const template = `<h3>SPESIFIKASI PRODUKSI APPAREL CUSTOM</h3>
      <p><strong>Model / Pola:</strong> Raglan / Regular Fit</p>
      <p><strong>Bahan Badan:</strong> Milano Dryfit Premium</p>
      <p><strong>Kerah:</strong> V-Neck Rib Spandex Elastis</p>
      <p><strong>Lengan:</strong> Manset Rib 2.5cm</p>
      <hr>
      <h4>Instruksi Sublimasi & Press:</h4>
      <ul>
        <li>Gunakan kertas transfer high-release 100gsm</li>
        <li>Suhu press 205°C durasi 32 detik</li>
        <li>Pastikan logo dada dan sponsor sejajar dan simetris</li>
      </ul>
      <h4>Instruksi Jahitan:</h4>
      <ul>
        <li>Jahit rantai pada bahu dan leher belakang</li>
        <li>Obras benang 4 kuat dan rapi</li>
        <li>Label size dan washing instruction terpasang rapi di leher dalam</li>
      </ul>`.replace(/>\s+</g, '><').trim();
    setContent((prev) => (prev ? prev + template : template));
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar userRole="Super Admin" userName="Admin Produksi" />

      <div className="flex-1 ml-0 lg:ml-64 flex flex-col min-w-0">
        <Navbar
          title={`Catatan & Spesifikasi: ${orderInfo.kode_order || (loading ? 'Memuat...' : '-')}`}
          subtitle={`Lembar kerja instruksi pengerjaan produksi untuk ${orderInfo.nama_team || ''}`}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 mt-16 max-w-5xl w-full mx-auto space-y-6">
          {/* Toast Notification */}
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

          {/* Action Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl no-print border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <Link
              href="/orders"
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-800"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Kembali ke Daftar Pesanan</span>
              <span className="sm:hidden">Kembali</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleInsertTemplate}
                disabled={loading || Boolean(notFound)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 transition border border-indigo-200 dark:border-indigo-500/30"
                title="Sisipkan template spesifikasi produksi siap pakai"
              >
                <Sparkles className="w-4 h-4" />
                <span>Sisipkan Template SOP</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={loading || Boolean(notFound)}
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak SPK</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving || loading || Boolean(notFound) || !isDirty}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-md shadow-blue-500/20 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : isDirty ? 'Simpan Catatan' : 'Tersimpan'}</span>
              </button>
            </div>
          </div>

          {/* Editor Container */}
          <div className="print-area bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Instruksi Teknis & Catatan Khusus
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Gunakan editor teks kaya untuk mencatat detail print, penomoran nama pemain, pola jahit, dan instruksi QC.
                </p>
              </div>
              <div className="hidden sm:block whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">
                Teks Format
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">Memuat catatan...</div>
            ) : notFound ? (
              <div className="p-12 text-center text-sm">
                <p className="font-semibold text-rose-600 dark:text-rose-400">{notFound}</p>
                <Link href="/orders" className="inline-block mt-3 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
                  Kembali ke daftar pesanan
                </Link>
              </div>
            ) : (
              <TipTapEditor
                content={content}
                onChange={(html) => setContent(html)}
                placeholder="Mulai ketik instruksi spesifikasi produksi atau gunakan tombol Sisipkan Template SOP..."
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

