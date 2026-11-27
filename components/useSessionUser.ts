'use client';

import { useEffect, useState } from 'react';
import { redirectToLogin } from '@/components/apiClient';

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role_id: number;
  role_name: string;
}

type Status = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

// Cache tingkat modul: bertahan selama navigasi client-side sehingga tidak ada flash "memeriksa sesi" tiap pindah halaman.
let cachedUser: SessionUser | null = null;
let inflight: Promise<SessionUser | null> | null = null;
const listeners = new Set<(u: SessionUser | null, s: Status) => void>();

async function loadUser(optional = false): Promise<SessionUser | null> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(optional ? '/api/auth/me?optional=1' : '/api/auth/me', { cache: 'no-store' });
      if (res.status === 401) {
        cachedUser = null;
        listeners.forEach((l) => l(null, 'unauthenticated'));
        return null;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data?.user) {
        cachedUser = data.user as SessionUser;
        listeners.forEach((l) => l(cachedUser, 'authenticated'));
        return cachedUser;
      }
      if (res.ok && data && data.authenticated === false) {
        cachedUser = null;
        listeners.forEach((l) => l(null, 'unauthenticated'));
        return null;
      }
      listeners.forEach((l) => l(cachedUser, 'error'));
      return cachedUser;
    } catch {
      listeners.forEach((l) => l(cachedUser, 'error'));
      return cachedUser;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function clearSessionCache() {
  cachedUser = null;
}

/**
 * Mengambil user login saat ini dari /api/auth/me.
 * @param requireAuth jika true, 401 akan otomatis redirect ke /login?next=...
 */
export function useSessionUser(requireAuth = false) {
  const [user, setUser] = useState<SessionUser | null>(cachedUser);
  const [status, setStatus] = useState<Status>(cachedUser ? 'authenticated' : 'loading');

  useEffect(() => {
    const listener = (u: SessionUser | null, s: Status) => {
      setUser(u);
      setStatus(s);
      if (s === 'unauthenticated' && requireAuth) redirectToLogin();
    };
    listeners.add(listener);
    loadUser(!requireAuth);
    return () => {
      listeners.delete(listener);
    };
  }, [requireAuth]);

  return { user, status };
}
