import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Laporan Bisnis' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
