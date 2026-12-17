import 'server-only';
import { z } from 'zod';
import { AuthError } from './auth';
import { requireAdmin } from './console-access';
import { getPool } from './db';
import type { UserProfile } from './types';

const optionalId = z.guid().optional();
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((value) => {
    const iso = value + ':00.000Z';
    const parsed = new Date(iso);
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString() === iso;
  });
const filters = z.object({
  category: z.enum(['AUDIT', 'ACTIVITY', 'SECURITY']).optional(),
  action: z
    .string()
    .regex(/^[A-Z][A-Z0-9_]{0,59}$/)
    .optional(),
  from: localDateTime.optional(),
  to: localDateTime.optional(),
  districtId: z.coerce.number().int().min(1).max(13).optional(),
  branchId: optionalId,
  actorId: optionalId,
  id: optionalId,
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).max(20000).default(1),
  format: z.literal('csv').optional(),
});

export async function findMonitorLogs(params: URLSearchParams, user: UserProfile) {
  requireAdmin(user);
  const f = filters.parse(Object.fromEntries([...params].filter(([, v]) => v !== '')));
  if (user.role === 'DISTRICT_ADMIN' && f.districtId && f.districtId !== user.districtId)
    throw new AuthError('ไม่มีสิทธิ์ดูอำเภออื่น', 403);
  const district = user.role === 'DISTRICT_ADMIN' ? user.districtId : f.districtId;
  if (f.from && f.to && f.from > f.to) throw new AuthError('ช่วงเวลาไม่ถูกต้อง', 400);
  if (f.format && (!f.from || !f.to || Date.parse(f.to + 'Z') - Date.parse(f.from + 'Z') > 31 * 86400000))
    throw new AuthError('กรุณาระบุช่วงเวลาส่งออกไม่เกิน 31 วัน', 400);
  if (f.id && f.format) throw new AuthError('ตัวกรองไม่ถูกต้อง', 400);

  const values: unknown[] = [];
  const clauses: string[] = [];
  function bind(value: unknown) {
    values.push(value);
    return '$' + values.length;
  }
  if (district) clauses.push(`l.district_id=${bind(district)}`);
  if (f.id) clauses.push(`l.id=${bind(f.id)}`);
  if (f.category) clauses.push(`l.category=${bind(f.category)}`);
  if (f.action) clauses.push(`l.action=${bind(f.action)}`);
  if (f.actorId) clauses.push(`l.actor_id=${bind(f.actorId)}`);
  if (f.branchId) clauses.push(`l.branch_ids @> ARRAY[${bind(f.branchId)}::uuid]`);
  if (f.from) clauses.push(`l.created_at >= (${bind(f.from)}::timestamp AT TIME ZONE 'Asia/Bangkok')`);
  if (f.to)
    clauses.push(
      `l.created_at < ((${bind(f.to)}::timestamp AT TIME ZONE 'Asia/Bangkok') + interval '1 minute')`,
    );
  if (f.q) {
    const arg = bind(f.q);
    clauses.push(
      `(strpos(lower(concat_ws(' ',l.entity_id,l.action,l.reason,l.details::text,l.before_data::text,l.after_data::text)),lower(${arg})) > 0)`,
    );
  }

  const pageSize = 40;
  const max = f.id ? 1 : f.format ? 5001 : pageSize + 1;
  const results = await getPool().query(
    `SELECT l.id,l.category,l.action,l.created_at,l.actor_id,u.full_name actor_name,l.district_id,d.name_th district_name,
      l.branch_ids,ARRAY(SELECT b.branch_name FROM branches b WHERE b.id=ANY(l.branch_ids) ORDER BY b.branch_name) branch_names,
      l.entity_type,l.entity_id${f.id || f.format ? ',l.reason,l.before_data,l.after_data,l.details,l.idempotency_key' : ''}
      ${f.id ? ',host(l.ip_address) ip_address,l.user_agent' : ''}
      FROM admin_monitor_logs l LEFT JOIN users u ON u.id=l.actor_id LEFT JOIN districts d ON d.id=l.district_id
      ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''}
      ORDER BY l.created_at DESC,l.id DESC LIMIT ${bind(max)} OFFSET ${bind(f.id || f.format ? 0 : (f.page - 1) * pageSize)}`,
    values,
  );
  if (f.id && !results.rowCount) throw new AuthError('ไม่พบรายการบันทึก', 404);
  if (f.format && results.rows.length > 5000)
    throw new AuthError('พบเกิน 5,000 รายการ กรุณาลดช่วงเวลาหรือเพิ่มตัวกรอง', 400);
  return {
    rows: f.id || f.format ? results.rows : results.rows.slice(0, pageSize),
    hasMore: !f.id && !f.format && results.rows.length > pageSize,
    format: f.format,
  };
}

export function monitorCsv(rows: Record<string, unknown>[]) {
  const columns = [
    'id',
    'category',
    'action',
    'created_at',
    'actor_id',
    'actor_name',
    'district_id',
    'district_name',
    'branch_ids',
    'branch_names',
    'entity_type',
    'entity_id',
    'idempotency_key',
    'reason',
    'before_data',
    'after_data',
    'details',
  ];
  function cell(value: unknown) {
    let printable =
      value == null
        ? ''
        : value instanceof Date
          ? value.toISOString()
          : typeof value === 'object'
            ? JSON.stringify(value)
            : String(value);
    if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(printable)) printable = "'" + printable;
    return '"' + printable.replaceAll('"', '""') + '"';
  }
  return (
    '\ufeff' +
    [columns.join(','), ...rows.map((row) => columns.map((key) => cell(row[key])).join(','))].join('\r\n')
  );
}
