import 'server-only';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import {verifyProductImage} from './product-images';
import { writeSecurityEvent } from './monitor-security';
import { getPool } from './db';
import { AuthError } from './auth';
import { assertDistrict, requireAdmin } from './console-access';
import { ROLE_ALIASES, ROLE_LABELS } from './console-types';
import type { UserProfile } from './types';
import { hashPassword } from './password.mjs';
import { isGoogleMapsUrl } from './branch-location.mjs';
const guid=z.guid(); const reason=z.string().trim().min(8,'กรุณาระบุเหตุผลอย่างน้อย 8 ตัวอักษร').max(500);
const masterReason=z.string().trim().max(500).optional();
const qty=z.number().int().min(1).max(1000000); const grams=z.number().int().min(1).max(50000);
async function audit(c:PoolClient,u:UserProfile,entity:string,id:string,before:unknown,after:unknown,why:string|null) {
  await c.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data,reason) VALUES($1,$2,$3,$4,$5,$6,$7)',[u.id,`ADMIN_${entity.toUpperCase()}`,entity,id,JSON.stringify(before),JSON.stringify(after),why]);
}
export async function mutateMaster(raw:unknown,user:UserProfile) {
  requireAdmin(user,true);
  const action=z.object({action:z.enum(['product','merge','user','branch','subdistrict','community'])}).parse(raw).action;
  const c=await getPool().connect();
  try {
    await c.query('BEGIN');
    let id:string; let before:unknown=null; let after:unknown; let why:string|null;
    if(action==='product') {
      const v=z.object({id:guid.optional(),barcode:z.string().trim().min(4).max(64),name:z.string().trim().min(1).max(200),categoryId:z.number().int().min(1).max(7),weight:grams,verified:z.boolean(),imageId:guid.nullish(),reason:masterReason}).parse(raw);why=v.reason||null;
      if(v.id) {
        before=(await c.query('SELECT * FROM products WHERE id=$1 AND merged_into_id IS NULL FOR UPDATE',[v.id])).rows[0];
        if(!before) throw new AuthError('ไม่พบสินค้าหรือถูกรวมแล้ว',404);
        if((before as {is_verified:boolean}).is_verified !== v.verified) why=reason.parse(v.reason ?? '');
        id=v.id;
        const currentImage=(before as {image_id:string|null}).image_id;
        const imageId=v.imageId===undefined?currentImage:v.imageId;
        if(imageId!==currentImage)await verifyProductImage(imageId,user.id,c);
        after=(await c.query('UPDATE products SET barcode=$2,product_name=$3,category_id=$4,default_weight_grams=$5,is_verified=$6,verified_by=$7,image_id=$8,updated_at=NOW() WHERE id=$1 RETURNING *',[id,v.barcode,v.name,v.categoryId,v.weight,v.verified,v.verified?user.id:null,imageId])).rows[0];
      } else {
        if(v.verified) why=reason.parse(v.reason ?? '');
        await verifyProductImage(v.imageId,user.id,c);
        after=(await c.query('INSERT INTO products(barcode,product_name,category_id,default_weight_grams,is_verified,created_by,verified_by,image_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[v.barcode,v.name,v.categoryId,v.weight,v.verified,user.id,v.verified?user.id:null,v.imageId])).rows[0];
        id=(after as {id:string}).id;
      }
    } else if(action==='merge') {
      const v=z.object({sourceId:guid,targetId:guid,reason}).parse(raw);why=v.reason||null;
      if(v.sourceId===v.targetId) throw new AuthError('เลือกสินค้าคนละรายการ',400);
      const rows=(await c.query('SELECT * FROM products WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[v.sourceId,v.targetId]])).rows;
      if(rows.length!==2 || rows.some(p=>p.merged_into_id)) throw new AuthError('สินค้าถูกรวมไปแล้ว กรุณาโหลดใหม่',409);
      before=rows; id=v.sourceId;
      await c.query('UPDATE products SET merged_into_id=$2,updated_at=NOW() WHERE id=$1 OR merged_into_id=$1',[v.sourceId,v.targetId]);
      await c.query('UPDATE user_stock_items SET product_id=$2,updated_at=NOW() WHERE product_id=$1',[v.sourceId,v.targetId]);
      after={sourceId:id,targetId:v.targetId,barcodeAliases:rows.map(p=>p.barcode),note:'เก็บน้ำหนักและหมวดหมู่ snapshot ในประวัติเดิม'};
    } else if(action==='user') {
      const role=z.enum(['STORE_STAFF','RECEIVER','SENDER','BOTH','DISTRICT_ADMIN','PROVINCE_ADMIN','AMPHOE_ADMIN','PROVINCIAL_ADMIN']).transform(r=>r in ROLE_ALIASES?ROLE_ALIASES[r as keyof typeof ROLE_ALIASES]:r as keyof typeof ROLE_LABELS);
      const v=z.object({id:guid.optional(),code:z.string().regex(/^[a-zA-Z0-9._-]{3,40}$/),username:z.string().regex(/^[a-z0-9._-]{3,80}$/),fullName:z.string().trim().min(2).max(150),role,branchId:guid.nullish(),network:z.enum(['พชอ.','พชต.','อพม.','กำนัน','ผญบ.','อสม.','รพ.สต.','อบต./เทศบาล','จังหวัด','อื่นๆ']),districtId:z.number().int().min(1).max(13).nullable(),subdistrictId:z.number().int().nullable(),active:z.boolean(),password:z.string().min(12).max(256).optional(),reason:masterReason}).parse(raw);why=v.reason||null;
      if(v.role==='STORE_STAFF'){
        const branch=(await c.query('SELECT district_id FROM branches WHERE id=$1 AND is_active',[v.branchId])).rows[0];
        if(!branch) throw new AuthError('กรุณาเลือกสาขาที่เปิดใช้งาน',400);
        v.districtId=branch.district_id;
        v.subdistrictId=null;
        v.network='อื่นๆ';
      } else if(v.branchId) throw new AuthError('เฉพาะบัญชีร้านที่ผูกสาขาได้',400);
      if(v.role!=='PROVINCE_ADMIN' && !v.districtId) throw new AuthError('ต้องกำหนดอำเภอให้เจ้าหน้าที่',400);
      if(v.subdistrictId && !(await c.query('SELECT 1 FROM subdistricts WHERE id=$1 AND district_id=$2',[v.subdistrictId,v.districtId])).rowCount) throw new AuthError('ตำบลไม่อยู่ในอำเภอที่เลือก',400);
      if(v.id===user.id && (!v.active || v.role!==user.role || v.districtId!==user.districtId)) throw new AuthError('ไม่สามารถปิดหรือลดสิทธิ์บัญชีตนเอง',409);
      await c.query('SELECT pg_advisory_xact_lock(919990)');
      if(v.id) {
        before=(await c.query('SELECT id,code,full_name,role,branch_id,network_affiliation,district_id,subdistrict_id,is_active FROM users WHERE id=$1 FOR UPDATE',[v.id])).rows[0];
        if(!before) throw new AuthError('ไม่พบผู้ใช้',404);
        if(((before as {role:string}).role==='STORE_STAFF')!==(v.role==='STORE_STAFF')) throw new AuthError('กรุณาสร้างบัญชีแยกสำหรับเจ้าหน้าที่ร้าน',400);
        if((before as {role:string}).role==='PROVINCE_ADMIN' && (!v.active || v.role!=='PROVINCE_ADMIN') && !(await c.query("SELECT 1 FROM users u JOIN auth_credentials a ON a.user_id=u.id WHERE u.role='PROVINCE_ADMIN' AND u.is_active AND u.id<>$1",[v.id])).rowCount) throw new AuthError('ต้องเหลือผู้ดูแลจังหวัดที่เข้าสู่ระบบได้อย่างน้อยหนึ่งคน',409);
      }
      const area=v.districtId?(await c.query('SELECT name_th FROM districts WHERE id=$1',[v.districtId])).rows[0]?.name_th:'ทั้งจังหวัด';
      if(!area) throw new AuthError('ไม่พบอำเภอ',400);
      const vals=[v.code,v.fullName,v.fullName.slice(0,80),v.role,ROLE_LABELS[v.role],v.network,v.districtId,v.subdistrictId,area,Array.from(v.fullName)[0],v.active,v.branchId??null];
      const result=v.id?await c.query('UPDATE users SET code=$1,full_name=$2,short_name=$3,role=$4,role_label=$5,network_affiliation=$6,district_id=$7,subdistrict_id=$8,area_label=$9,avatar_char=$10,is_active=$11,branch_id=$12 WHERE id=$13 RETURNING id,code,full_name,role,branch_id,district_id,subdistrict_id,is_active',[...vals,v.id]):await c.query('INSERT INTO users(code,full_name,short_name,role,role_label,network_affiliation,district_id,subdistrict_id,area_label,avatar_char,is_active,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,code,full_name,role,branch_id,district_id,subdistrict_id,is_active',vals);
      after=result.rows[0]; id=result.rows[0].id;
      const credential=(await c.query('SELECT username FROM auth_credentials WHERE user_id=$1',[id])).rows[0];
      if(!credential && !v.password) throw new AuthError('บัญชีใหม่ต้องกำหนดรหัสผ่านอย่างน้อย 12 ตัวอักษร',400);
      if(v.password) await c.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET username=EXCLUDED.username,password_hash=EXCLUDED.password_hash,updated_at=NOW()',[id,v.username,await hashPassword(v.password)]);
      else await c.query('UPDATE auth_credentials SET username=$2,updated_at=NOW() WHERE user_id=$1',[id,v.username]);
      const revoked = await c.query('DELETE FROM auth_sessions WHERE user_id=$1',[id]);
      if(revoked.rowCount) await writeSecurityEvent({action:'SESSION_REVOKED',actorId:user.id,subjectId:id,context:'account',count:revoked.rowCount,provinceOnly:true},c);
    } else if(action==='branch') {
      const v=z.object({id:guid.optional(),code:z.string().trim().min(1).max(20),name:z.string().trim().min(1).max(150),districtId:z.number().int().min(1).max(13),subdistrictId:z.number().int().nullable(),active:z.boolean(),latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional(),googleMapsUrl:z.string().trim().max(2048).refine(isGoogleMapsUrl,'ใช้ลิงก์ Google Maps แบบ HTTPS เท่านั้น').nullable().optional(),reason:masterReason}).parse(raw);why=v.reason||null;
      if(v.subdistrictId && !(await c.query('SELECT 1 FROM subdistricts WHERE id=$1 AND district_id=$2',[v.subdistrictId,v.districtId])).rowCount) throw new AuthError('ตำบลไม่ตรงอำเภอ',400);
      if(v.id) before=(await c.query('SELECT * FROM branches WHERE id=$1 FOR UPDATE',[v.id])).rows[0];
      if(v.id && !before) throw new AuthError('ไม่พบสาขา',404);
      const old=before as {latitude:number|null;longitude:number|null;google_maps_url:string|null;is_active:boolean}|null;
      if(old && old.is_active !== v.active) why=reason.parse(v.reason ?? '');
      const latitude=v.latitude===undefined?old?.latitude??null:v.latitude;
      const longitude=v.longitude===undefined?old?.longitude??null:v.longitude;
      const maps=v.googleMapsUrl===undefined?old?.google_maps_url??null:v.googleMapsUrl;
      if((latitude===null)!==(longitude===null))throw new AuthError('กรุณากรอกละติจูดและลองจิจูดให้ครบคู่ หรือเว้นทั้งสองช่อง',400);
      const result=v.id?await c.query('UPDATE branches SET branch_code=$2,branch_name=$3,district_id=$4,subdistrict_id=$5,is_active=$6,latitude=$7,longitude=$8,google_maps_url=$9 WHERE id=$1 RETURNING *',[v.id,v.code,v.name,v.districtId,v.subdistrictId,v.active,latitude,longitude,maps]):await c.query('INSERT INTO branches(branch_code,branch_name,district_id,subdistrict_id,is_active,latitude,longitude,google_maps_url) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[v.code,v.name,v.districtId,v.subdistrictId,v.active,latitude,longitude,maps]);
      after=result.rows[0];id=result.rows[0].id;
    } else if(action==='subdistrict') {
      const v=z.object({id:z.number().int().positive(),districtId:z.number().int().min(1).max(13),name:z.string().trim().min(1).max(100),reason:masterReason}).parse(raw);why=v.reason||null;
      before=(await c.query('SELECT * FROM subdistricts WHERE id=$1 FOR UPDATE',[v.id])).rows[0]??null;
      if(before && (before as {district_id:number}).district_id!==v.districtId) throw new AuthError('ไม่สามารถย้ายตำบลที่มีข้อมูลอ้างอิงข้ามอำเภอ',409);
      after=(await c.query('INSERT INTO subdistricts(id,district_id,name_th) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET name_th=EXCLUDED.name_th RETURNING *',[v.id,v.districtId,v.name])).rows[0];id=String(v.id);
    } else {
      const v=z.object({id:guid.optional(),subdistrictId:z.number().int().positive(),name:z.string().trim().min(1).max(150),villageNo:z.string().max(20).nullable(),latitude:z.number().min(-90).max(90).nullable(),longitude:z.number().min(-180).max(180).nullable(),active:z.boolean(),reason:masterReason}).parse(raw);why=v.reason||null;
      const area=(await c.query('SELECT s.name_th sub,d.name_th district FROM subdistricts s JOIN districts d ON d.id=s.district_id WHERE s.id=$1',[v.subdistrictId])).rows[0];
      if(!area) throw new AuthError('ไม่พบตำบล',400);
      if(v.id) before=(await c.query('SELECT * FROM communities WHERE id=$1 FOR UPDATE',[v.id])).rows[0];
      if(v.id && !before) throw new AuthError('ไม่พบชุมชน',404);
      const label=`${v.name} ${v.villageNo??''} ${area.sub} ${area.district}`.trim();
      const vals=[v.subdistrictId,v.name,v.villageNo,label,v.latitude,v.longitude,v.active];
      const result=v.id?await c.query('UPDATE communities SET subdistrict_id=$1,name_th=$2,village_no=$3,full_label=$4,latitude=$5,longitude=$6,is_active=$7 WHERE id=$8 RETURNING *',[...vals,v.id]):await c.query('INSERT INTO communities(subdistrict_id,name_th,village_no,full_label,latitude,longitude,is_active) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',vals);
      after=result.rows[0];id=result.rows[0].id;
    }
    await audit(c,user,action,id,before,after,why);await c.query('COMMIT');return {ok:true,id};
  } catch(error) {await c.query('ROLLBACK');throw error;} finally {c.release();}
}

export async function adjustTransaction(raw:unknown,user:UserProfile) {
  requireAdmin(user);
  const v=z.object({kind:z.enum(['pickup','transfer','delivery']),id:guid,expectedRevision:z.number().int().min(0),reason,items:z.array(z.object({id:guid,quantity:qty,weight:grams})).max(500).default([]),communityId:guid.optional(),people:z.number().int().positive().max(10000).optional(),households:z.number().int().positive().max(10000).optional(),note:z.string().max(500).optional()}).parse(raw);
  if(new Set(v.items.map(i=>i.id)).size!==v.items.length) throw new AuthError('รายการสินค้าซ้ำ',400);
  const c=await getPool().connect();
  const table={pickup:'pickup_batches',transfer:'stock_transfers',delivery:'deliveries'}[v.kind];
  const itemTable={pickup:'pickup_items',transfer:'stock_transfer_items',delivery:'delivery_items'}[v.kind];
  const fk={pickup:'pickup_batch_id',transfer:'transfer_id',delivery:'delivery_id'}[v.kind];
  try {
    await c.query('BEGIN');
    const parent=(await c.query(`SELECT * FROM ${table} WHERE id=$1 FOR UPDATE`,[v.id])).rows[0];
    if(!parent) throw new AuthError('ไม่พบรายการ',404);
    const area=(await c.query('SELECT district_id FROM v_console_transactions WHERE id=$1 AND kind=$2',[v.id,v.kind])).rows[0];assertDistrict(user,area?.district_id);
    if(parent.revision!==v.expectedRevision) throw new AuthError('รายการถูกแก้ไขแล้ว กรุณาโหลดใหม่',409);
    const original=(await c.query(`SELECT * FROM ${itemTable} WHERE ${fk}=$1 ORDER BY id FOR UPDATE`,[v.id])).rows;
    for(const item of v.items) {
      const old=original.find(i=>i.id===item.id);if(!old) throw new AuthError('รายการสินค้าไม่ตรงธุรกรรม',400);
      if(v.kind==='pickup') {
        if(old.is_rejected) {await c.query('UPDATE pickup_items SET quantity_pcs=$2,weight_per_unit_grams=$3 WHERE id=$1',[item.id,item.quantity,item.weight]);continue;}
        const stocks=(await c.query('SELECT * FROM user_stock_items WHERE pickup_batch_id=$1 AND product_id=$2 ORDER BY id FOR UPDATE',[v.id,old.product_id])).rows;
        if(stocks.length!==1 || (await c.query('SELECT 1 FROM stock_transfer_items WHERE source_stock_item_id=ANY($1::uuid[]) UNION ALL SELECT 1 FROM delivery_items WHERE stock_item_id=ANY($1::uuid[])',[stocks.map(s=>s.id)])).rowCount) throw new AuthError('ล็อตนี้โอนหรือส่งมอบแล้ว ให้ปรับรายการปลายทางแทนเพื่อรักษายอดสต็อก',409);
        await c.query("UPDATE user_stock_items SET quantity_pcs=$2,weight_per_unit_grams=$3,status='IN_STOCK',updated_at=NOW() WHERE id=$1",[stocks[0].id,item.quantity,item.weight]);
      } else if(v.kind==='delivery') {
        const stock=(await c.query('SELECT * FROM user_stock_items WHERE id=$1 FOR UPDATE',[old.stock_item_id])).rows[0];
        const remaining=stock.quantity_pcs+old.quantity_pcs-item.quantity;
        if(remaining<0) throw new AuthError('สต็อกไม่พอสำหรับเพิ่มจำนวนส่งมอบ',409);
        await c.query("UPDATE user_stock_items SET quantity_pcs=$2,status=CASE WHEN $2=0 THEN 'DELIVERED'::stock_status ELSE 'IN_STOCK'::stock_status END,updated_at=NOW() WHERE id=$1",[stock.id,remaining]);
      } else {
        const stocks=(await c.query('SELECT * FROM user_stock_items WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[old.source_stock_item_id,old.target_stock_item_id]])).rows;
        const source=stocks.find(s=>s.id===old.source_stock_item_id);const target=stocks.find(s=>s.id===old.target_stock_item_id);
        if((await c.query('SELECT 1 FROM stock_transfer_items WHERE source_stock_item_id=$1 UNION ALL SELECT 1 FROM delivery_items WHERE stock_item_id=$1',[target.id])).rowCount) throw new AuthError('สต็อกปลายทางถูกใช้แล้ว ไม่สามารถเปลี่ยนการโอนย้อนหลัง',409);
        if(item.weight!==old.weight_per_unit_grams) throw new AuthError('การโอนแก้ได้เฉพาะจำนวน น้ำหนักต้องแก้ที่รับเข้าหรือส่งมอบ',409);
        const delta=item.quantity-old.quantity_pcs;
        if(source.quantity_pcs<delta || target.quantity_pcs+delta<0) throw new AuthError('สต็อกไม่เพียงพอสำหรับปรับยอดโอน',409);
        await c.query("UPDATE user_stock_items SET quantity_pcs=$2,status=CASE WHEN $2=0 THEN 'TRANSFERRED_OUT'::stock_status ELSE 'IN_STOCK'::stock_status END,updated_at=NOW() WHERE id=$1",[source.id,source.quantity_pcs-delta]);
        await c.query("UPDATE user_stock_items SET quantity_pcs=$2,status='IN_STOCK',updated_at=NOW() WHERE id=$1",[target.id,target.quantity_pcs+delta]);
      }
      await c.query(`UPDATE ${itemTable} SET quantity_pcs=$2,weight_per_unit_grams=$3 WHERE id=$1`,[item.id,item.quantity,item.weight]);
    }
    if(v.kind==='delivery' && v.communityId) {
      const area=(await c.query('SELECT c.full_label,c.subdistrict_id,s.district_id FROM communities c JOIN subdistricts s ON s.id=c.subdistrict_id WHERE c.id=$1 AND c.is_active',[v.communityId])).rows[0];
      if(!area) throw new AuthError('ไม่พบชุมชน',400);assertDistrict(user,area.district_id);
      await c.query('UPDATE deliveries SET community_id=$2,community_name_snapshot=$3,district_id=$4,subdistrict_id=$5 WHERE id=$1',[v.id,v.communityId,area.full_label,area.district_id,area.subdistrict_id]);
    }
    if(v.kind==='delivery') await c.query('UPDATE deliveries SET vulnerable_people_count=COALESCE($2,vulnerable_people_count),households_count=COALESCE($3,households_count) WHERE id=$1',[v.id,v.people??null,v.households??null]);
    if(v.kind==='transfer') await c.query('UPDATE stock_transfers SET total_pieces=(SELECT SUM(quantity_pcs) FROM stock_transfer_items WHERE transfer_id=$1),total_weight_grams=(SELECT SUM(total_weight_grams) FROM stock_transfer_items WHERE transfer_id=$1) WHERE id=$1',[v.id]);
    await c.query(`UPDATE ${table} SET revision=revision+1,note=COALESCE($2,note) WHERE id=$1`,[v.id,v.note??null]);
    const after={parent:(await c.query(`SELECT * FROM ${table} WHERE id=$1`,[v.id])).rows[0],items:(await c.query(`SELECT * FROM ${itemTable} WHERE ${fk}=$1 ORDER BY id`,[v.id])).rows};
    await audit(c,user,table,v.id,{parent,items:original},after,v.reason);await c.query('COMMIT');return {ok:true,revision:parent.revision+1};
  } catch(error) {await c.query('ROLLBACK');throw error;} finally {c.release();}
}
