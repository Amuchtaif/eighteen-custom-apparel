import React from 'react';
import { MoveHorizontal } from 'lucide-react';

/** Petunjuk "geser" untuk tabel/papan yang bisa di-scroll horizontal; hanya tampil di layar kecil. */
export default function ScrollHint({ label = 'Geser ke samping untuk melihat kolom lainnya', className = '' }: { label?: string; className?: string }) {
  return (
    <p className={`md:hidden flex items-center gap-1.5 px-4 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 ${className}`}>
      <MoveHorizontal className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </p>
  );
}
