import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiError, assertSameOrigin, hashToken, SESSION_COOKIE } from '@/lib/auth';
import { logSecurityEvent } from '@/lib/monitor-security';
import { getPool } from '@/lib/db';
export async function POST(request: Request) {
  try {
    await assertSameOrigin();
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (token) {
      const deleted = await getPool().query('DELETE FROM auth_sessions WHERE token_hash=$1 RETURNING user_id', [hashToken(token)]);
      if (deleted.rowCount) await logSecurityEvent({action:'LOGOUT',actorId:deleted.rows[0].user_id,context:'logout',request:request.headers});
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE);
    res.cookies.delete('sfs_user_id');
    return res;
  } catch (error) { return apiError(error, 503); }
}
