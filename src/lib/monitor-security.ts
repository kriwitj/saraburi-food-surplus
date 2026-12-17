import 'server-only';
import { isIP } from 'node:net';
import { headers } from 'next/headers';
import type { PoolClient } from 'pg';
import { getPool } from './db';

type Action =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'SESSION_REVOKED'
  | 'ACCESS_DENIED'
  | 'UPLOAD_REJECTED'
  | 'LOG_EXPORT';

interface SecurityEvent {
  action: Action;
  actorId?: string | null;
  subjectId?: string;
  context: 'login' | 'logout' | 'api' | 'admin' | 'photo' | 'product-import' | 'account' | 'monitor';
  status?: number;
  count?: number;
  provinceOnly?: boolean;
  request?: Pick<Headers, 'get'>;
}

export async function writeSecurityEvent(event: SecurityEvent, client?: PoolClient) {
  const h = event.request ?? (await headers());
  const forwarded =
    process.env.SFS_TRUST_PROXY_CLIENT_IP === 'true' ? h.get('x-sfs-client-ip')?.trim() : undefined;
  const ip = forwarded && isIP(forwarded) ? forwarded : null;
  const agent =
    h
      .get('user-agent')
      ?.replace(/[\x00-\x1f\x7f]/g, ' ')
      .slice(0, 350) || null;

  await (client ?? getPool()).query(
    `INSERT INTO admin_monitor_logs(category,action,actor_id,district_id,branch_ids,
        entity_type,entity_id,details,ip_address,user_agent)
      SELECT 'SECURITY',$1,$2,CASE WHEN $7::boolean THEN NULL ELSE coalesce(b.district_id,u.district_id) END,
        array_remove(ARRAY[u.branch_id],NULL),CASE WHEN $3::uuid IS NULL THEN NULL ELSE 'user' END,
        ($3::uuid)::text,$4,$5,$6
      FROM (SELECT 1) seed
      LEFT JOIN users u ON u.id=coalesce($3::uuid,$2::uuid)
      LEFT JOIN branches b ON b.id=u.branch_id`,
    [
      event.action,
      event.actorId ?? null,
      event.subjectId ?? null,
      JSON.stringify({ context: event.context, status: event.status, count: event.count }),
      ip,
      agent,
      event.provinceOnly ?? false,
    ],
  );
}

// Read/validation failures can still return their intended response during a logging outage.
export async function logSecurityEvent(event: SecurityEvent) {
  try {
    await writeSecurityEvent(event);
  } catch {
    console.error('[admin-monitor] Could not record a security event', event.action);
  }
}
