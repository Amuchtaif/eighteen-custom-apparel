import { NextRequest, NextResponse } from 'next/server';
import { authCookieOptions, COOKIE_NAME } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ success: true, message: 'Logout berhasil.' });
  // Same attributes as when the cookie was set (path/sameSite/secure) + maxAge 0 + past expiry.
  response.cookies.set(COOKIE_NAME, '', { ...authCookieOptions(req, 0), expires: new Date(0) });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
