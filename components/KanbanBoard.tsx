'use client';

import React, { useState, useEffect } from 'react';
import {
  DndContext,
  closestCorners,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Order } from '@/lib/types';
import { calculateDeadlineInfo, formatRupiah } from '@/lib/utils';
import { Clock, ShieldAlert, Sparkles, MapPin, CheckCircle2, AlertTriangle, X } from 'lucide-react';

interface KanbanBoardProps {
  initialOrders: Order[];
  onStageChange: (orderId: number, newStage: string) => Promise<void>;
  /** false = role tanpa izin ubah tahapan (drag dinonaktifkan, papan hanya-baca) */
  canEdit?: boolean;
}

// Status lama yang ditampilkan di kolom Antrian
const ANTRIAN_ALIASES = ['Antrian', 'Menunggu Produksi'];

/** Kolom tempat sebuah status ditampilkan (status alias dipetakan ke kolomnya). */
function columnOf(status: string): string {
  return ANTRIAN_ALIASES.includes(status) ? 'Antrian' : status;
}

const DEADLINE_BADGE: Record<string, string> = {
  red: 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
  orange: 'bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  yellow: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  blue: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
};

const STAGES = [
  { id: 'Antrian', label: 'Antrian Desain', color: 'border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/40' },
  { id: 'Print', label: 'Printing Sublim', color: 'border-blue-300 dark:border-blue-500/40 bg-blue-50/50 dark:bg-blue-500/10' },
  { id: 'Press', label: 'Pemanas / Press', color: 'border-purple-300 dark:border-purple-500/40 bg-purple-50/50 dark:bg-purple-500/10' },
  { id: 'Pola', label: 'Pemotongan Pola', color: 'border-orange-300 dark:border-orange-500/40 bg-orange-50/50 dark:bg-orange-500/10' },
  { id: 'Jahit', label: 'Penjahitan', color: 'border-yellow-300 dark:border-yellow-500/40 bg-yellow-50/50 dark:bg-yellow-500/10' },
  { id: 'Finish', label: 'Finishing & QC', color: 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/10' },
  { id: 'Siap Kirim', label: 'Siap Dikirim', color: 'border-teal-300 dark:border-teal-500/40 bg-teal-50/50 dark:bg-teal-500/10' },
  { id: 'Selesai', label: 'Pesanan Selesai', color: 'border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/40' },
];

function KanbanCard({ order, isOverlay = false }: { order: Order; isOverlay?: boolean }) {
  const deadlineInfo = calculateDeadlineInfo(order.deadline);
  const isPremium = order.package_name?.toLowerCase().includes('premium');

  return (
    <div
      className={`p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition cursor-grab active:cursor-grabbing ${
        isOverlay ? 'shadow-xl ring-2 ring-blue-500 scale-105 rotate-1' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
          {order.kode_order}
        </span>
        {isPremium && (
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
            <Sparkles className="w-3 h-3 text-amber-500 fill-amber-500" />
            Premium
          </span>
        )}
      </div>

      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate mb-1">
        {order.nama_team}
      </h4>

      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mb-2">
        {order.customer_name || 'Customer'} • <span className="font-medium text-slate-700 dark:text-slate-200">{order.bahan}</span>
      </p>

      {/* Badges info */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
        {/* Deadline Badge */}
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${DEADLINE_BADGE[deadlineInfo.tier] || DEADLINE_BADGE.blue} ${deadlineInfo.daysLeft <= 0 && order.status_produksi !== 'Selesai' ? 'font-extrabold' : ''}`}>
          <Clock className="w-3 h-3" />
          {deadlineInfo.text}
        </span>

        {/* Location Badge */}
        {order.lokasi_produksi && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
            <MapPin className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
            {order.lokasi_produksi}
          </span>
        )}

        <span className="ml-auto text-xs font-bold text-blue-700 dark:text-blue-300">
          {order.qty_esti} pcs
        </span>
      </div>
    </div>
  );
}

function SortableItem({ order, disabled = false }: { order: Order; disabled?: boolean }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: order.id.toString(), data: { order }, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div ref={setNodeRef} style={{ ...style, touchAction: 'manipulation' }} {...attributes} {...listeners}>
      <KanbanCard order={order} />
    </div>
  );
}

function KanbanColumn({
  stage,
  orders,
  disabled = false,
}: {
  stage: (typeof STAGES)[0];
  orders: Order[];
  disabled?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.id,
  });

  return (
    <div
      ref={setNodeRef}
      className={`w-[85vw] sm:w-72 snap-start flex-shrink-0 flex flex-col rounded-2xl border transition-colors ${stage.color} ${
        isOver ? 'ring-2 ring-blue-500 bg-blue-100/40 dark:bg-blue-500/20' : ''
      }`}
    >
      {/* Column Header */}
      <div className="p-3.5 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wider">{stage.label}</h3>
          <span className="px-2 py-0.5 text-xs font-extrabold rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-800">
            {orders.length}
          </span>
        </div>
      </div>

      {/* Cards List */}
      <div className="p-2.5 flex-1 space-y-2.5 overflow-y-auto max-h-[calc(100vh-250px)] min-h-[140px]">
        <SortableContext
          items={orders.map((o) => o.id.toString())}
          strategy={verticalListSortingStrategy}
        >
          {orders.map((order) => (
            <SortableItem key={order.id} order={order} disabled={disabled} />
          ))}
        </SortableContext>
        {orders.length === 0 && (
          <div className="h-24 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Tidak ada pesanan
          </div>
        )}
      </div>
    </div>
  );
}

export default function KanbanBoard({ initialOrders, onStageChange, canEdit = true }: KanbanBoardProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Notifikasi rollback hilang otomatis setelah 6 detik (timer dibersihkan saat unmount / pesan baru)
  useEffect(() => {
    if (!errorMessage) return;
    const t = setTimeout(() => setErrorMessage(null), 6000);
    return () => clearTimeout(t);
  }, [errorMessage]);

  // Sinkronisasi state internal saat initialOrders berubah dari parent
  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Touch: tahan 200ms sebelum drag agar scroll horizontal papan di ponsel tetap berfungsi
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const found = orders.find((o) => o.id.toString() === active.id);
    if (found) setActiveOrder(found);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveOrder(null);
    if (!canEdit) return;

    if (!over) return;

    const activeId = Number(active.id);
    const order = orders.find((o) => o.id === activeId);
    if (!order) return;

    let targetStage = over.id.toString();

    // If dropped over another card instead of column directly
    const overOrder = orders.find((o) => o.id.toString() === over.id);
    if (overOrder) {
      targetStage = columnOf(overOrder.status_produksi);
    }

    // Abaikan drop di kolom yang sama (termasuk status alias seperti 'Menunggu Produksi' di kolom Antrian)
    if (columnOf(order.status_produksi) !== targetStage) {
      // Simpan status asal kartu untuk rollback per-kartu
      const previousStatus = order.status_produksi;

      try {
        await onStageChange(activeId, targetStage);
      } catch (err: any) {
        // Rollback HANYA kartu yang gagal (perpindahan kartu lain yang sukses tidak ikut dibatalkan)
        setOrders((prev) => prev.map((o) => (o.id === activeId ? { ...o, status_produksi: previousStatus } : o)));
        const errorText =
          err?.message ||
          `Gagal memindahkan pesanan ${order.kode_order} (${order.nama_team}) ke tahap ${targetStage}. Perubahan dibatalkan.`;
        setErrorMessage(`${errorText} Posisi kartu dikembalikan.`);
      }
    }
  };

  return (
    <div className="relative">
      {!canEdit && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-amber-300">
          Mode lihat saja: role Anda tidak memiliki izin memindahkan tahapan produksi.
        </div>
      )}
      {/* Toast Alert Rollback */}
      {errorMessage && (
        <div className="fixed top-20 left-4 right-4 sm:left-auto sm:right-8 sm:max-w-md z-[70] p-4 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-3 border bg-rose-600 text-white border-rose-500 animate-fadeIn">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-1 rounded hover:bg-rose-700 transition ml-2"
            aria-label="Tutup Notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveOrder(null)}
      >
        <p className="md:hidden mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Geser ke samping untuk melihat tahap lain ({STAGES.length} tahap) →</p>
        <div className="flex gap-4 overflow-x-auto pb-6 pt-2 snap-x snap-mandatory scroll-px-4">
          {STAGES.map((stage) => {
            const stageOrders = orders.filter((o) => columnOf(o.status_produksi) === stage.id);
            return <KanbanColumn key={stage.id} stage={stage} orders={stageOrders} disabled={!canEdit} />;
          })}
        </div>

        <DragOverlay>
          {activeOrder ? <KanbanCard order={activeOrder} isOverlay /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}