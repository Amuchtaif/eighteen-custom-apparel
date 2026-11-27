import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Rekap Absensi' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
