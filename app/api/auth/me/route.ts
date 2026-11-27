import { NextRequest, NextResponse } from 'next/server';
import { requireSession, HttpError, handleApiError } from '../../_lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const isOptional = new URL(req.url).searchParams.get('optional') === '1';
  try {
    // Re-validated against the DB: deactivated accounts and role changes apply immediately.
    const session = await requireSession(req);
    return NextResponse.json(
      { success: true, authenticated: true, user: session.user },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
      if (isOptional) {
        return NextResponse.json(
          { success: true, authenticated: false, user: null },
          { status: 200, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return NextResponse.json(
        { success: false, user: null, message: error.message },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return handleApiError(error, 'GET /api/auth/me');
  }
}
