'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  UserCheck,
  ShoppingBag,
  Kanban,
  CalendarDays,
  Users,
  Clock,
  Receipt,
  CreditCard,
  BarChart3,
  Settings,
  LogOut,
  Loader2,
  X,
} from 'lucide-react';
import { useSessionUser, clearSessionCache } from '@/components/useSessionUser';
import { canAccessPath, dashboardPathForRole, roleAccess } from '@/components/apiClient';

interface SidebarProps {
  /** @deprecated role kini diambil dari sesi login (/api/auth/me). */
  userRole?: string;
  /** @deprecated nama kini diambil dari sesi login (/api/auth/me). */
  userName?: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function Sidebar(_props: SidebarProps) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { user, status } = useSessionUser(true);

  const roleName = user?.role_name || '';
  const allowed = user ? canAccessPath(pathname, roleName) : true;

  // Guard rute berbasis role: jika role tidak berhak membuka halaman ini, arahkan ke dashboard yang sesuai
  useEffect(() => {
    if (user && !allowed) {
      router.replace(dashboardPathForRole(roleName));
    }
  }, [user, allowed, roleName, router]);

  useEffect(() => {
    const handleToggle = () => setIsOpen((prev) => !prev);
    const handleClose = () => setIsOpen(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('toggle-sidebar', handleToggle);
    window.addEventListener('close-sidebar', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('toggle-sidebar', handleToggle);
      window.removeEventListener('close-sidebar', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Tutup drawer saat navigasi rute berubah
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Kunci scroll body saat drawer mobile terbuka
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error(e);
    } finally {
      clearSessionCache();
      // Hard navigation agar seluruh state client & cache router dibersihkan
      window.location.href = '/login';
    }
  };

  const access = roleAccess(roleName);
  const displayName = user?.name || 'Memuat...';
  const displayRole = user?.role_name || '-';

  const navItems = [
    {
      group: 'Menu Utama',
      items: [
        ...(access.executiveDashboard
          ? [{ href: '/dashboard', label: 'Dasbor Eksekutif', icon: LayoutDashboard }]
          : []),
        { href: '/employee/dashboard', label: 'Dasbor Karyawan', icon: UserCheck },
      ],
    },
    {
      group: 'Produksi & Order',
      items: [
        { href: '/orders', label: 'Pesanan Produksi', icon: ShoppingBag },
        { href: '/orders/kanban', label: 'Kanban Alur Produksi', icon: Kanban },
        { href: '/orders/calendar', label: 'Kalender Deadline', icon: CalendarDays },
      ],
    },
    {
      group: 'SDM & Absensi',
      items: [
        ...(access.employees ? [{ href: '/employees', label: 'Data Karyawan', icon: Users }] : []),
        ...(access.attendancesRecap ? [{ href: '/attendances', label: 'Rekap Absensi', icon: Clock }] : []),
      ],
    },
    {
      group: 'Keuangan',
      items: access.finance
        ? [
            { href: '/invoices', label: 'Faktur / Invoice', icon: Receipt },
            { href: '/payments', label: 'Pencatatan Bayar', icon: CreditCard },
          ]
        : [],
    },
    {
      group: 'Sistem',
      items: [
        ...(access.reports ? [{ href: '/reports', label: 'Laporan Bisnis', icon: BarChart3 }] : []),
        ...(access.settings ? [{ href: '/settings', label: 'Master Data & Shift', icon: Settings }] : []),
      ],
    },
  ];

  // Menu aktif = href terpanjang yang cocok (agar /orders/kanban tidak ikut menyalakan /orders)
  const allHrefs = navItems.flatMap((g) => g.items.map((i) => i.href));
  const activeHref = allHrefs
    .filter((href) => pathname === href || pathname.startsWith(href + '/'))
    .sort((a, b) => b.length - a.length)[0];

  const showGuardOverlay = status === 'loading' || status === 'unauthenticated' || (user && !allowed);

  return (
    <>
      {/* Overlay pemeriksaan sesi/akses: mencegah konten terlarang tampil sebelum sesi tervalidasi */}
      {showGuardOverlay && (
        <div className="fixed inset-0 z-[60] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-xs font-semibold">
            {status === 'unauthenticated'
              ? 'Sesi berakhir, mengalihkan ke halaman login...'
              : user && !allowed
              ? 'Anda tidak memiliki akses ke halaman ini. Mengalihkan...'
              : 'Memeriksa sesi login...'}
          </p>
        </div>
      )}

      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-30 lg:hidden transition-opacity duration-300"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`w-64 bg-slate-900 text-slate-300 flex flex-col h-screen h-[100dvh] fixed left-0 top-0 z-40 select-none border-r border-slate-800 transition-transform duration-300 ease-in-out print:hidden ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800 bg-slate-950/40">
          <Link href={dashboardPathForRole(roleName)} className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center p-1 overflow-hidden shadow-md shadow-blue-500/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Eighteen Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="font-extrabold text-white text-base leading-tight tracking-tight">EIGHTEEN</h1>
              <p className="text-[11px] text-blue-400 font-medium">Custom Apparel ERP</p>
            </div>
          </Link>

          {/* Close button on mobile */}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            aria-label="Tutup Menu Navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
          {navItems.map((group) => {
            if (group.items.length === 0) return null;
            return (
              <div key={group.group}>
                <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">{group.group}</p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const isActive = item.href === activeHref;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User & Logout Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-8 h-8 flex-shrink-0 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-blue-400">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-white truncate">{displayName}</p>
                <p className="text-[11px] text-slate-400 truncate">{displayRole}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Keluar"
              aria-label="Keluar dari sistem"
              className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition disabled:opacity-50"
            >
              {loggingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
