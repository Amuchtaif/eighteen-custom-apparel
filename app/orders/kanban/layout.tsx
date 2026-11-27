import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Kanban Produksi' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
