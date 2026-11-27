/**
 * Single source of truth for production stage <-> progress flag mapping,
 * shared by toggle-progress, kanban and orders (DB-10).
 *
 * Convention (same as the Kanban board): status_produksi = the LAST completed stage.
 *   no flag            -> 'Antrian'
 *   print              -> 'Print'
 *   ... jahit          -> 'Jahit'
 *   finish (all done)  -> 'Selesai' (or keeps 'Finish' / 'Siap Kirim' if the order is already there)
 */

export const PRODUCTION_STAGES = ['Antrian', 'Print', 'Press', 'Pola', 'Jahit', 'Finish', 'Siap Kirim', 'Selesai'] as const;
export type ProductionStage = (typeof PRODUCTION_STAGES)[number];

export const PROGRESS_KEYS = ['print', 'press', 'pola', 'jahit', 'finish'] as const;
export type ProgressKey = (typeof PROGRESS_KEYS)[number];

export const STAGE_LABEL: Record<ProgressKey, ProductionStage> = {
  print: 'Print',
  press: 'Press',
  pola: 'Pola',
  jahit: 'Jahit',
  finish: 'Finish',
};

export function isProductionStage(value: unknown): value is ProductionStage {
  return typeof value === 'string' && (PRODUCTION_STAGES as readonly string[]).includes(value);
}

/** Flags that must be 1 when an order is placed in `stage` (Kanban). */
export function flagsForStage(stage: ProductionStage): Record<ProgressKey, 0 | 1> {
  const doneCount: Record<ProductionStage, number> = {
    Antrian: 0,
    Print: 1,
    Press: 2,
    Pola: 3,
    Jahit: 4,
    Finish: 5,
    'Siap Kirim': 5,
    Selesai: 5,
  };
  const n = doneCount[stage];
  return PROGRESS_KEYS.reduce(
    (acc, key, idx) => ({ ...acc, [key]: idx < n ? 1 : 0 }),
    {} as Record<ProgressKey, 0 | 1>
  );
}

/** status_produksi derived from progress flags (checklist toggle). */
export function statusFromFlags(progress: Record<string, any>, currentStatus?: string | null): ProductionStage {
  let lastDone = -1;
  PROGRESS_KEYS.forEach((key, idx) => {
    if (Number(progress[`${key}_status`]) === 1) lastDone = idx;
  });
  if (lastDone === -1) return 'Antrian';
  if (lastDone === PROGRESS_KEYS.length - 1) {
    // Finished: keep a later manual stage (Finish / Siap Kirim / Selesai) instead of overwriting it.
    if (currentStatus === 'Finish' || currentStatus === 'Siap Kirim' || currentStatus === 'Selesai') {
      return currentStatus;
    }
    return 'Selesai';
  }
  return STAGE_LABEL[PROGRESS_KEYS[lastDone]];
}

export function progressSummary(progress: Record<string, any>) {
  const completed = PROGRESS_KEYS.filter((k) => Number(progress[`${k}_status`]) === 1).length;
  return { completed, total: PROGRESS_KEYS.length, percentage: Math.round((completed / PROGRESS_KEYS.length) * 100) };
}

/** Payment status for orders.status_pembayaran enum('Belum DP','DP','Lunas') (DB-01). */
export function paymentStatus(total: number, paid: number): 'Belum DP' | 'DP' | 'Lunas' {
  if (total > 0 && paid >= total) return 'Lunas';
  if (paid > 0) return 'DP';
  return 'Belum DP';
}

/** Invoice status from amount paid. */
export function invoiceStatus(total: number, paid: number): 'unpaid' | 'partially_paid' | 'paid' {
  if (total > 0 && paid >= total) return 'paid';
  if (paid > 0) return 'partially_paid';
  return 'unpaid';
}

/** Round money to 2 decimals (DECIMAL(15,2)). */
export function money(n: number): number {
  return Math.round(n * 100) / 100;
}
