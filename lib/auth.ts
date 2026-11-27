import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { AuthSession } from './types';

export const COOKIE_NAME = 'auth_token';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/** `secure` only when the request really arrived over HTTPS (directly or via a proxy). */
export function isHttpsRequest(req: NextRequest): boolean {
  const forwarded = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return req.nextUrl.protocol === 'https:' || forwarded === 'https';
}

export function authCookieOptions(req: NextRequest, maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is missing or empty.');
  }
  return secret;
}

export function signToken(payload: AuthSession['user']): string {
  const { id, name, email, role_id, role_name } = payload;
  return jwt.sign({ id, name, email, role_id, role_name }, getJwtSecret(), {
    expiresIn: SESSION_MAX_AGE_SECONDS,
    algorithm: 'HS256',
  });
}

export function verifyToken(token: string): AuthSession['user'] | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as any;
    if (!decoded || typeof decoded !== 'object' || !Number.isSafeInteger(Number(decoded.id))) return null;
    return {
      id: Number(decoded.id),
      name: String(decoded.name ?? ''),
      email: String(decoded.email ?? ''),
      role_id: Number(decoded.role_id),
      role_name: String(decoded.role_name ?? ''),
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const user = verifyToken(token);
  if (!user) return null;

  return { user };
}

export function getSessionFromRequest(req: NextRequest): AuthSession | null {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const user = verifyToken(token);
  if (!user) return null;

  return { user };
}

export function getDashboardRedirect(roleName?: string): string {
  if (!roleName) return '/login';
  const r = roleName.toLowerCase();
  if (r === 'owner' || r === 'super admin') {
    return '/dashboard';
  }
  return '/employee/dashboard';
}

export function isAllowedRole(roleName?: string, allowedRoles: string[] = []): boolean {
  if (!roleName) return false;
  const r = roleName.toLowerCase().trim();
  return allowedRoles.some((ar) => ar.toLowerCase().trim() === r);
}
