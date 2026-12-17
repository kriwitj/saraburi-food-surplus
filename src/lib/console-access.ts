import 'server-only';
import { z } from 'zod';
import { AuthError } from './auth';
import type { UserProfile } from './types';
import { isAdmin, type ConsoleFilters } from './console-types';
export function requireAdmin(user:UserProfile, provinceOnly=false) {
  if (!isAdmin(user) || (provinceOnly && user.role!=='PROVINCE_ADMIN')) throw new AuthError('ไม่มีสิทธิ์ใช้งานส่วนนี้',403);
  if (user.role==='DISTRICT_ADMIN' && !user.districtId) throw new AuthError('บัญชีแอดมินยังไม่ได้ผูกอำเภอ',403);
}
export function assertDistrict(user:UserProfile,districtId:number|null) {
  if (user.role!=='PROVINCE_ADMIN' && (!user.districtId || user.districtId!==districtId)) throw new AuthError('ข้อมูลอยู่นอกพื้นที่รับผิดชอบ',403);
}
const date = z.iso.date();
export function consoleFilters(params:URLSearchParams,user:UserProfile):ConsoleFilters {
  const now = new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'});
  const currentYear = now.slice(0,4);
  const parsed = z.object({
    start:date, end:date, districtId:z.coerce.number().int().min(1).max(13).optional(),
    branchId:z.guid().optional(), actorId:z.guid().optional(),targetId:z.guid().optional(),
    kind:z.enum(['pickup','transfer','delivery']).optional(), status:z.enum(['NO_GOODS','RECEIVED','REJECTED','TRANSFERRED','DELIVERED']).optional(),
    q:z.string().max(150).optional(),mine:z.enum(['true','false']).optional().transform(v=>v==='true'),page:z.coerce.number().int().min(1).max(100000),limit:z.coerce.number().int().min(1).max(100)
  }).safeParse({start:params.get('start')||`${currentYear}-01-01`,end:params.get('end')||`${currentYear}-12-31`,...Object.fromEntries([...params].filter(([,v])=>v!=='')),page:params.get('page')||1,limit:params.get('limit')||50});
  if (!parsed.success) throw new AuthError('ตัวกรองไม่ถูกต้อง',400);
  if (parsed.data.start>parsed.data.end) throw new AuthError('วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด',400);
  if (user.role!=='PROVINCE_ADMIN') {
    if (parsed.data.districtId && parsed.data.districtId!==user.districtId) throw new AuthError('ไม่มีสิทธิ์ดูอำเภออื่น',403);
    if (!user.districtId) throw new AuthError('กรุณาผูกพื้นที่ให้บัญชีนี้',403);
    parsed.data.districtId=user.districtId;
  }
  return parsed.data;
}
