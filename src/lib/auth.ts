import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { after } from 'next/server';
import { logSecurityEvent } from './monitor-security';
import { getPool, isDatabaseConfigured } from './db';
import { getUserById } from './store';
import type { UserProfile } from './types';

export const SESSION_COOKIE = 'sfs_session';
export const SESSION_SECONDS = 60 * 60 * 12;
export class AuthError extends Error {
  constructor(message = 'กรุณาเข้าสู่ระบบ', public status = 401) { super(message); }
}
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export async function assertSameOrigin() {
  const h = await headers();
  const origin = h.get('origin');
  const expected = process.env.APP_ORIGIN;
  // Local testing may use both the computer's LAN address and localhost.
  // Production continues to accept only its configured canonical origin.
  const localOrigins = process.env.NODE_ENV === 'development'
    ? (process.env.APP_ALLOWED_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean)
    : [];
  if (!origin || (expected ? origin !== expected && !localOrigins.includes(origin) : new URL(origin).host !== h.get('host'))) {
    throw new AuthError('คำขอไม่ถูกต้อง กรุณาเปิดจากเว็บไซต์ของระบบ', 403);
  }
}
// Field and back-office callers deny store accounts by default.
export async function getActiveUser(): Promise<UserProfile> {
  const user = await getSessionUser();
  if (user.role === 'STORE_STAFF') throw new AuthError('เฉพาะเจ้าหน้าที่พื้นที่และผู้ดูแล', 403);
  return user;
}
export async function getSessionUser(): Promise<UserProfile> {
  // Read request state before environment checks so builds without database
  // secrets cannot prerender authenticated routes as permanent redirects.
  const cookieStore = await cookies();
  if (!isDatabaseConfigured()) throw new AuthError('ยังไม่ได้ตั้งค่าฐานข้อมูลสำหรับเข้าสู่ระบบ', 503);
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new AuthError();
  const { rows } = await getPool().query(
    `SELECT s.user_id FROM auth_sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.is_active=TRUE AND (u.branch_id IS NULL OR EXISTS(SELECT FROM branches b WHERE b.id=u.branch_id AND b.is_active))`, [hashToken(token)]);
  if (!rows[0]) throw new AuthError();
  const user = await getUserById(rows[0].user_id);
  if (!user) throw new AuthError();
  const expectedActor = (await headers()).get('x-sfs-actor-id');
  if (expectedActor && expectedActor !== user.id) throw new AuthError('บัญชีในเบราว์เซอร์เปลี่ยนแล้ว กรุณาโหลดหน้าใหม่ก่อนส่งข้อมูล', 409);
  return user;
}
export async function createSession(userId: string) {
  const token = randomBytes(32).toString('hex');
  await getPool().query(`INSERT INTO auth_sessions(token_hash,user_id,expires_at)
    VALUES($1,$2,NOW()+INTERVAL '12 hours')`, [hashToken(token), userId]);
  return token;
}
export function apiError(error: unknown, fallbackStatus = 400) {
  const status = error instanceof AuthError ? error.status : fallbackStatus;
  if (status === 403) after(async () => {
    const user = await getSessionUser().catch(() => null);
    await logSecurityEvent({action:'ACCESS_DENIED',actorId:user?.id,context:'api',status});
  });
  const message = error instanceof AuthError ? error.message :
    status >= 500 ? 'ระบบไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแล' : error instanceof Error ? error.message : 'ไม่สามารถบันทึกข้อมูลได้';
  return Response.json({ error: message }, { status });
}
