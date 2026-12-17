import 'server-only';
import { getPool } from './db';
import { AuthError } from './auth';
import { assertDistrict } from './console-access';
import { isAdmin, type ConsoleFilters, type ConsoleTransaction } from './console-types';
import type { UserProfile } from './types';
export async function transactions(f:ConsoleFilters,user:UserProfile) {
  const values:(string|number)[]=[f.start,f.end]; const where=['t.day BETWEEN $1::date AND $2::date'];
  const add=(sql:string,value:string|number)=>{values.push(value);where.push(sql.replaceAll('?',`$${values.length}`));};
  if(f.districtId) add('t.district_id=?',f.districtId);
  if(f.branchId) add('?::uuid=ANY(t.branch_ids)',f.branchId);
  if(f.actorId) add('t.actor_id=?',f.actorId);
  if(f.targetId) add('t.target_id=?',f.targetId);
  if(f.kind) add('t.kind=?',f.kind);
  if(f.status) add('t.status=?',f.status);
  if(f.q) add("(t.code ILIKE ? OR t.actor_name ILIKE ? OR t.target_name ILIKE ? OR t.branch_names ILIKE ? OR t.note ILIKE ?)",`%${f.q}%`);
  if(!isAdmin(user)||f.mine) add('(t.actor_id=? OR t.target_id=? OR (t.kind=\'delivery\' AND EXISTS(SELECT 1 FROM delivery_items i WHERE i.delivery_id=t.id AND i.origin_receiver_id=?)))',user.id);
  const sql=where.join(' AND '); const pool=getPool();
  const [count,rows]=await Promise.all([pool.query(`SELECT COUNT(*)::int total FROM v_console_transactions t WHERE ${sql}`,values),pool.query(`SELECT t.*,TO_CHAR(t.day,'YYYY-MM-DD') AS "day" FROM v_console_transactions t WHERE ${sql} ORDER BY occurred_at DESC,id LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,f.limit,(f.page-1)*f.limit])]);
  return {rows:rows.rows as ConsoleTransaction[],total:count.rows[0].total,page:f.page,limit:f.limit};
}
export async function transactionDetail(kind:string,id:string,user:UserProfile) {
  const pool=getPool(); const row=(await pool.query('SELECT t.*,TO_CHAR(t.day,\'YYYY-MM-DD\') AS "day" FROM v_console_transactions t WHERE id=$1 AND kind=$2',[id,kind])).rows[0];
  if(!row) throw new AuthError('ไม่พบรายการ',404);
  if(isAdmin(user)) assertDistrict(user,row.district_id);
  else if(row.actor_id!==user.id && row.target_id!==user.id && !(kind==='delivery' && (await pool.query('SELECT 1 FROM delivery_items WHERE delivery_id=$1 AND origin_receiver_id=$2',[id,user.id])).rowCount)) throw new AuthError('ไม่มีสิทธิ์ดูรายการนี้',403);
  let items; let photos; let delivery=null;
  if(kind==='pickup') {
    items=await pool.query('SELECT i.*,p.product_name,p.barcode FROM pickup_items i JOIN products p ON p.id=i.product_id WHERE i.pickup_batch_id=$1 ORDER BY i.id',[id]);
    photos=await pool.query("SELECT photo_url url,'pickup' purpose FROM pickup_batches WHERE id=$1 AND photo_url IS NOT NULL",[id]);
  } else if(kind==='transfer') {
    items=await pool.query('SELECT i.*,p.product_name,p.barcode FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE i.transfer_id=$1 ORDER BY i.id',[id]);
    photos=await pool.query("SELECT DISTINCT p.photo_url url,'pickup' purpose FROM stock_transfer_items i JOIN user_stock_items s ON s.id=i.source_stock_item_id JOIN pickup_batches p ON p.id=s.pickup_batch_id WHERE i.transfer_id=$1 AND p.photo_url IS NOT NULL",[id]);
  } else {
    items=await pool.query('SELECT i.*,p.product_name,p.barcode FROM delivery_items i JOIN products p ON p.id=i.product_id WHERE i.delivery_id=$1 ORDER BY i.id',[id]);
    photos=await pool.query("SELECT photo_url url,'delivery' purpose FROM deliveries WHERE id=$1 AND photo_url IS NOT NULL UNION SELECT DISTINCT p.photo_url,'pickup' FROM delivery_items i JOIN user_stock_items s ON s.id=i.stock_item_id JOIN pickup_batches p ON p.id=s.pickup_batch_id WHERE i.delivery_id=$1 AND p.photo_url IS NOT NULL",[id]);
    delivery=(await pool.query('SELECT d.*,c.latitude,c.longitude FROM deliveries d LEFT JOIN communities c ON c.id=d.community_id WHERE d.id=$1',[id])).rows[0];
  }
  const audit=await pool.query('SELECT a.id,a.action,a.reason,a.before_data,a.after_data,a.created_at,u.full_name actor FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.entity_id=$1 ORDER BY a.created_at DESC',[id]);
  return {transaction:row as ConsoleTransaction,items:items.rows,photos:photos.rows,delivery,audit:audit.rows};
}
