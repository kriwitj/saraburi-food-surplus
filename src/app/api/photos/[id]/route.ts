import { apiError, getSessionUser } from '@/lib/auth';
import { getPool } from '@/lib/db';
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(); const { id } = await context.params;
    if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
    const { rows } = await getPool().query('SELECT owner_id,data,content_type,branch_id FROM evidence_photos WHERE id=$1', [id]);
    const photo = rows[0];
    if (!photo) return new Response(null, { status: 404 });
    if(user.role==='STORE_STAFF') {
      if(!user.branchId || photo.branch_id!==user.branchId) return new Response(null,{status:404});
    } else if(photo.branch_id) {
      const allowed = await getPool().query(`SELECT FROM store_declarations d JOIN branches b ON b.id=d.branch_id
        WHERE d.photo_id=$1 AND b.is_active AND ($2::boolean OR b.district_id=$3)
        AND ($4::boolean OR (d.status='READY_FOR_PICKUP' AND d.declared_on=CURRENT_DATE))`,
        [id,user.role==='PROVINCE_ADMIN',user.districtId,['PROVINCE_ADMIN','DISTRICT_ADMIN'].includes(user.role)]);
      if(user.role==='SENDER'||!allowed.rowCount) return new Response(null,{status:404});
    } else if(photo.owner_id!==user.id && user.role!=='PROVINCE_ADMIN') {
      if(user.role!=='DISTRICT_ADMIN'||!user.districtId)return new Response(null,{status:404});
      const allowed=await getPool().query(`SELECT 1 FROM pickup_batches p JOIN branches b ON b.id=p.branch_id WHERE p.photo_url=$1 AND b.district_id=$2
        UNION SELECT 1 FROM pickup_batches p JOIN user_stock_items s ON s.pickup_batch_id=p.id JOIN stock_transfer_items ti ON ti.source_stock_item_id=s.id JOIN stock_transfers t ON t.id=ti.transfer_id JOIN users recipient ON recipient.id=t.to_user_id WHERE p.photo_url=$1 AND recipient.district_id=$2
        UNION SELECT 1 FROM deliveries d WHERE d.photo_url=$1 AND d.district_id=$2
        UNION SELECT 1 FROM pickup_batches p JOIN user_stock_items s ON s.pickup_batch_id=p.id JOIN delivery_items i ON i.stock_item_id=s.id JOIN deliveries d ON d.id=i.delivery_id WHERE p.photo_url=$1 AND d.district_id=$2`,[`/api/photos/${id}`,user.districtId]);
      if(!allowed.rowCount)return new Response(null,{status:404});
    }
    return new Response(new Uint8Array(photo.data), { headers: { 'Content-Type': photo.content_type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch(error) { return apiError(error, 503); }
}
