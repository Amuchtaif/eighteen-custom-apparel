'use client';

import React, { useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import idLocale from '@fullcalendar/core/locales/id';
import { Order } from '@/lib/types';
import { calculateDeadlineInfo } from '@/lib/utils';

interface CalendarViewProps {
  orders: Order[];
  onOrderClick?: (order: Order) => void;
}

/**
 * Warna event mengikuti legenda di halaman kalender:
 * Selesai = hijau, Terlambat = merah (prioritas tertinggi untuk order belum selesai),
 * Tahap Pola / H-3 = oranye, Tahap Jahit / H-7 = amber, selain itu biru.
 */
export function eventColorFor(order: Pick<Order, 'status_produksi' | 'deadline'>): string {
  if (order.status_produksi === 'Selesai') return '#047857';
  const { daysLeft } = calculateDeadlineInfo(order.deadline);
  if (daysLeft < 0) return '#dc2626';
  if (order.status_produksi === 'Pola' || daysLeft <= 3) return '#c2410c';
  if (order.status_produksi === 'Jahit' || daysLeft <= 7) return '#b45309';
  return '#0369a1';
}

export default function CalendarView({ orders, onOrderClick }: CalendarViewProps) {
  const events = useMemo(
    () =>
      orders
        .filter((o) => o.deadline)
        .map((o) => {
          const color = eventColorFor(o);
          return {
            id: o.id.toString(),
            title: `${o.kode_order} • ${o.nama_team} (${o.qty_esti} pcs)`,
            // Ambil bagian tanggal saja agar event all-day tidak bergeser zona waktu
            start: String(o.deadline).slice(0, 10),
            allDay: true,
            backgroundColor: color,
            borderColor: color,
            extendedProps: { order: o },
          };
        }),
    [orders]
  );

  return (
    <div className="bg-white dark:bg-slate-900 p-3 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek',
        }}
        events={events}
        eventClick={(info) => {
          info.jsEvent.preventDefault();
          if (onOrderClick && info.event.extendedProps.order) {
            onOrderClick(info.event.extendedProps.order);
          }
        }}
        dayMaxEvents={2}
        eventDisplay="block"
        height="auto"
        locale={idLocale}
        buttonText={{
          today: 'Hari Ini',
          month: 'Bulan',
          week: 'Minggu',
        }}
      />
    </div>
  );
}
