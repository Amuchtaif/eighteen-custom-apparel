import type { Metadata } from 'next';

// template diteruskan agar sub-halaman tetap berformat '<judul> · Eighteen ERP'
export const metadata: Metadata = { title: { default: 'Form Pemesanan', template: '%s · Eighteen ERP' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
