'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, ShieldCheck, Menu } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { useSessionUser } from '@/components/useSessionUser';

interface NavbarProps {
  title?: string;
  subtitle?: string;
  userName?: string;
  userRole?: string;
}

export default function Navbar({
  title = 'Sistem Produksi Eighteen',
  subtitle = 'Kelola pesanan apparel & operasional konveksi',
  userRole,
}: NavbarProps) {
  // Badge role diambil dari sesi login aktif (sebelumnya default 'Staff' untuk semua user)
  const { user } = useSessionUser();
  const roleLabel = user?.role_name || userRole || '-';

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('toggle-sidebar'));
    }
  };

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 fixed top-0 right-0 left-0 lg:left-64 z-20 px-4 sm:px-8 print:hidden flex items-center justify-between transition-colors duration-200">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleToggleSidebar}
          className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-700 flex-shrink-0"
          title="Buka Menu Navigasi"
          aria-label="Toggle Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white leading-tight truncate">{title}</h2>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium truncate hidden sm:block">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        {/* Shortcut to public tracking */}
        <Link
          href="/track-order"
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Lacak Pesanan</span>
        </Link>

        {/* Shortcut to custom order */}
        <Link
          href="/custom-order"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 transition border border-blue-200 dark:border-blue-800/60"
        >
          <span>+ Form Order Baru</span>
        </Link>

        {/* Theme Toggle Button */}
        <ThemeToggle />

        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

        {/* Role indicator badge */}
        <div className="hidden sm:flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="max-w-[120px] truncate">{roleLabel}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
