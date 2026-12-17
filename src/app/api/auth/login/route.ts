import { NextRequest, NextResponse } from 'next/server';
import { logSecurityEvent } from '@/lib/monitor-security';
import { z } from 'zod';
import { apiError, assertSameOrigin, AuthError, createSession, hashToken, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { verifyPassword } from '@/lib/password.mjs';

const schema = z.object({ username: z.string().trim().min(1).max(80).transform(s => s.toLowerCase()), password: z.string().min(1).max(256), desktop: z.boolean().default(false) });
export async function POST(req: NextRequest) {
  let actorId: string | undefined;
  try {
    await assertSameOrigin();
    const input = schema.safeParse(await req.json());
    if (!input.success) throw new AuthError('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน', 400);
    const pool = getPool();
    // Limits persist across workers; client IP headers are not trusted.
    const limit = await pool.query(`INSERT INTO login_attempts(attempt_key) VALUES($1)
      ON CONFLICT(attempt_key) DO UPDATE SET
      attempts=CASE WHEN login_attempts.window_started_at < NOW()-INTERVAL '15 minutes' THEN 1 ELSE login_attempts.attempts+1 END,
      window_started_at=CASE WHEN login_attempts.window_started_at < NOW()-INTERVAL '15 minutes' THEN NOW() ELSE login_attempts.window_started_at END
      RETURNING attempts`, [hashToken(input.data.username)]);
    if (limit.rows[0].attempts > 10) throw new AuthError('ลองเข้าสู่ระบบหลายครั้ง กรุณารอ 15 นาที', 429);
    const { rows } = await pool.query(`SELECT c.*, u.is_active, u.role FROM auth_credentials c JOIN users u ON u.id=c.user_id WHERE username=$1 AND (u.branch_id IS NULL OR EXISTS(SELECT FROM branches b WHERE b.id=u.branch_id AND b.is_active))`, [input.data.username]);
    const account = rows[0];
    actorId = account?.user_id;
    const dummy = 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);
    const valid = await verifyPassword(input.data.password, account?.password_hash ?? dummy);
    if (!valid || !account?.is_active) throw new AuthError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    const token = await createSession(account.user_id);
    await logSecurityEvent({action:'LOGIN_SUCCESS',actorId,context:'login',request:req.headers});
    const res = NextResponse.json({ ok: true, redirectTo: account.role==='STORE_STAFF' ? '/store' : input.data.desktop ? (['DISTRICT_ADMIN','PROVINCE_ADMIN'].includes(account.role) ? '/admin/dashboard' : '/operations/stock') : '/field' });
    res.headers.set('Cache-Control', 'no-store');
    res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production' || process.env.SESSION_COOKIE_SECURE === 'true', sameSite: 'lax', path: '/', maxAge: SESSION_SECONDS });
    res.cookies.delete('sfs_user_id');
    return res;
  } catch (error) {
    await logSecurityEvent({action:'LOGIN_FAILED',actorId,context:'login',status:error instanceof AuthError ? error.status : 503,request:req.headers});
    return apiError(error, 503);
  }
}
