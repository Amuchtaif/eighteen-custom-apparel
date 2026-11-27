import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Catatan Spesifikasi' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
