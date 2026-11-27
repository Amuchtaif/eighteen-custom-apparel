import './globals.css';
import type { Metadata, Viewport } from 'next';

// Script anti-flash: diterapkan sebelum paint pertama agar tema tersimpan (default: light)
// tidak berkedip saat halaman dimuat & konsisten di semua halaman (termasuk yang tidak memuat ThemeToggle).
const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');var d=document.documentElement;if(t==='dark'){d.classList.add('dark');d.style.colorScheme='dark';}else{d.classList.remove('dark');d.style.colorScheme='light';}}catch(e){}})();`;

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f172a',
};

export const metadata: Metadata = {
  title: {
    default: 'Eighteen Custom Apparel - Order & Production Management',
    template: '%s · Eighteen ERP',
  },
  description: 'Sistem Manajemen Pesanan dan Alur Produksi Terintegrasi untuk Konveksi & Custom Sportswear',
  // Ikon diambil otomatis dari app/icon.png & app/apple-icon.png (konvensi file Next.js).
  // Jangan daftarkan '/icon.png' manual: bentrok dengan public/ dan memicu 500.
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}

