import { NextRequest, NextResponse } from 'next/server';

/**
 * Page guard (Edge runtime). Back-office pages require a valid, unexpired HS256 JWT
 * in the `auth_token` cookie; otherwise the browser is sent to /login?next=<path>.
 * API routes do their own checks (incl. DB re-validation) and are not matched here.
 */

const COOKIE_NAME = 'auth_token';

function base64UrlToBytes(input: string): Uint8Array {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function verifyJwtHs256(token: string, secret: string): Promise<Record<string, any> | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(h)));
    if (header?.alg !== 'HS256') return null;

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify('HMAC', key, base64UrlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(p)));
    if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const secret = process.env.JWT_SECRET;
  const payload = token && secret ? await verifyJwtHs256(token, secret) : null;

  if (!payload || String(payload.role_name || '').toLowerCase() === 'customer') {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', req.nextUrl.pathname);
    const res = NextResponse.redirect(loginUrl);
    if (token) res.cookies.delete(COOKIE_NAME); // drop invalid/expired cookie
    return res;
  }

  // Page-level RBAC, same matrix as the API (ROLE_GROUPS in app/api/_lib/http.ts).
  if (!canOpenPage(req.nextUrl.pathname, String(payload.role_name || ''))) {
    const home = req.nextUrl.clone();
    home.pathname = '/employee/dashboard';
    home.search = '';
    return NextResponse.redirect(home);
  }

  return NextResponse.next();
}

function canOpenPage(pathname: string, roleName: string): boolean {
  const r = roleName.trim().toLowerCase();
  const top = r === 'super admin' || r === 'owner';
  const is = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  if (is('/dashboard')) return top || r === 'admin';
  if (is('/employees')) return top;
  if (is('/attendances')) return top || r === 'admin';
  if (is('/invoices') || is('/payments')) return top || r === 'finance';
  if (is('/reports')) return top || r === 'admin' || r === 'finance';
  if (is('/settings')) return top || r === 'admin';
  return true; // /employee/dashboard, /orders/** : every logged-in staff member
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/employee/:path*',
    '/employees/:path*',
    '/orders/:path*',
    '/attendances/:path*',
    '/invoices/:path*',
    '/payments/:path*',
    '/reports/:path*',
    '/settings/:path*',
  ],
};
