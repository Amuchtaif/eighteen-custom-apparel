import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query, queryOne } from '@/lib/db';
import { signToken, getDashboardRedirect, authCookieOptions, COOKIE_NAME } from '@/lib/auth';
import { readJson, handleApiError, jsonError } from '../../_lib/http';

export async function POST(req: NextRequest) {
  try {
    const body = await readJson(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return jsonError(400, 'Email dan password wajib diisi.');
    }
    if (email.length > 255 || password.length > 200) {
      return jsonError(401, 'Email atau password salah.');
    }

    const user = await queryOne<any>(
      `SELECT u.id, u.name, u.email, u.password, u.role_id, r.name AS role_name,
              (SELECT e.status FROM employees e WHERE e.user_id = u.id AND e.deleted_at IS NULL ORDER BY e.id DESC LIMIT 1) AS employee_status
         FROM users u
         JOIN roles r ON u.role_id = r.id
        WHERE u.email = ? AND u.is_active = 1 AND u.deleted_at IS NULL
        LIMIT 1`,
      [email]
    );

    // Verify password first so the response never reveals whether an email exists or which role it has.
    const isMatch = user ? await bcrypt.compare(password, String(user.password || '')) : false;
    if (!user || !isMatch) {
      return jsonError(401, 'Email atau password salah.');
    }

    if (String(user.role_name || '').toLowerCase() === 'customer') {
      return jsonError(403, 'Akses tidak diizinkan. Pelanggan tidak memiliki akses login.');
    }
    if (user.employee_status && user.employee_status !== 'active') {
      return jsonError(403, 'Akun karyawan Anda sedang nonaktif. Hubungi HRD/Admin.');
    }

    const payload = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
      role_id: Number(user.role_id),
      role_name: user.role_name,
    };

    const token = signToken(payload);
    const redirectUrl = getDashboardRedirect(user.role_name);

    await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]).catch(() => undefined);

    const response = NextResponse.json({
      success: true,
      message: 'Login berhasil.',
      user: payload,
      redirectUrl,
    });
    response.cookies.set(COOKIE_NAME, token, authCookieOptions(req));
    return response;
  } catch (error) {
    return handleApiError(error, 'POST /api/auth/login');
  }
}
