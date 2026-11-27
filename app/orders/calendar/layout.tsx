import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Kalender Deadline' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
