import { NextRequest } from 'next/server';
import { HttpError } from './http';

/**
 * Small in-memory fixed-window rate limiter for public endpoints (custom-order, track-order).
 * Per Node process; good enough for a single `next start` instance. Use a shared store
 * (e.g. Redis) if the app is ever scaled horizontally.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function clientIp(req: NextRequest): string {
  return (
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    req.ip ||
    'unknown'
  );
}

export function enforceRateLimit(req: NextRequest, scope: string, limit: number, windowMs: number) {
  const now = Date.now();
  const key = `${scope}:${clientIp(req)}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    bucket.count += 1;
    if (bucket.count > limit) {
      const minutes = Math.max(1, Math.ceil((bucket.resetAt - now) / 60000));
      throw new HttpError(429, `Terlalu banyak permintaan. Coba lagi dalam ${minutes} menit.`);
    }
  }
  if (buckets.size > 5000) {
    buckets.forEach((b, k) => {
      if (b.resetAt <= now) buckets.delete(k);
    });
  }
}
