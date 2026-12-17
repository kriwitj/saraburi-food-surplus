import 'server-only';
import { getPool } from './db';
import type { UserProfile } from './types';
import { isAdmin, type ConsoleFilters, type ReportRow } from './console-types';
export function reportWhere(f:ConsoleFilters,user:UserProfile,alias='r') {
  const values:(string|number)[]=[f.start,f.end];
  const conditions=[`${alias}.delivery_date BETWEEN $1::date AND $2::date`];
  const add=(sql:string,value:string|number)=>{ values.push(value); conditions.push(sql.replace('?',`$${values.length}`)); };
  if(f.districtId) add(`${alias}.district_id=?`,f.districtId);
  if(f.branchId) add(`${alias}.branch_id=?`,f.branchId);
  if(f.actorId) add(`EXISTS(SELECT 1 FROM delivery_items di WHERE di.delivery_id=${alias}.delivery_id AND di.origin_receiver_id=?)`,f.actorId);
  if(f.targetId) add(`EXISTS(SELECT 1 FROM deliveries d WHERE d.id=${alias}.delivery_id AND d.deliverer_id=?)`,f.targetId);
  if(!isAdmin(user)) add(`(${alias}.delivery_id IN (SELECT id FROM deliveries WHERE deliverer_id=? UNION SELECT delivery_id FROM delivery_items WHERE origin_receiver_id=$${values.length+1}))`,user.id);
  return {sql:conditions.join(' AND '),values};
}
export async function reportRows(f:ConsoleFilters,user:UserProfile):Promise<ReportRow[]> {
  const w=reportWhere(f,user);
  const {rows}=await getPool().query(`WITH scoped AS (SELECT r.*,ROW_NUMBER() OVER(PARTITION BY delivery_id ORDER BY branch_id) row_no FROM v_provincial_delivery_report r WHERE ${w.sql})
    SELECT *,TO_CHAR(delivery_date,'YYYY-MM-DD') delivery_date,
      CASE WHEN row_no=1 THEN vulnerable_people_count ELSE 0 END vulnerable_people_count,
      CASE WHEN row_no=1 THEN households_count ELSE 0 END households_count
    FROM scoped ORDER BY scoped.delivery_date,scoped.district_id,scoped.delivery_code,scoped.branch_id`,w.values);
  return rows.map(r=>({...r,total_weight_kg:Number(r.total_weight_grams)/1000}));
}
export async function dashboard(f:ConsoleFilters,user:UserProfile) {
  const pool=getPool(); const w=reportWhere(f,user);
  const values=[f.start,f.end,f.districtId??null];
  const [totals,categories,districts,branches,aging,cohort,counts]=await Promise.all([
    pool.query(`WITH scoped AS(SELECT * FROM v_provincial_delivery_report r WHERE ${w.sql}), weights AS(SELECT COALESCE(SUM(total_weight_grams),0) grams,COALESCE(SUM(total_pieces),0) pieces FROM scoped), people AS(SELECT COALESCE(SUM(vulnerable_people_count),0) people,COALESCE(SUM(households_count),0) households FROM deliveries WHERE id IN(SELECT delivery_id FROM scoped)) SELECT * FROM weights CROSS JOIN people`,w.values),
    pool.query(`SELECT COALESCE(SUM(dairy_grams),0) dairy,COALESCE(SUM(bakery_grams),0) bakery,COALESCE(SUM(beverage_grams),0) beverage,COALESCE(SUM(meat_grams),0) meat,COALESCE(SUM(produce_grams),0) produce,COALESCE(SUM(other_grams),0) other,COALESCE(SUM(coffee_grams),0) coffee FROM v_provincial_delivery_report r WHERE ${w.sql}`,w.values),
    pool.query(`SELECT d.id,d.name_th,COALESCE(SUM(r.total_weight_grams),0)::bigint grams,COALESCE(SUM(r.total_pieces),0)::bigint pieces FROM districts d LEFT JOIN v_provincial_delivery_report r ON r.district_id=d.id AND ${w.sql} WHERE ($${w.values.length+1}::int IS NULL OR d.id=$${w.values.length+1}) GROUP BY d.id ORDER BY grams DESC,d.id`,[...w.values,f.districtId??null]),
    pool.query(`SELECT branch_id id,branch_name name_th,SUM(total_weight_grams)::bigint grams,SUM(total_pieces)::bigint pieces FROM v_provincial_delivery_report r WHERE ${w.sql} GROUP BY branch_id,branch_name ORDER BY grams DESC`,w.values),
    pool.query(`SELECT s.id,p.product_name,u.full_name holder,b.branch_name,s.quantity_pcs,s.total_weight_grams,s.expiry_date::text,
      FLOOR(EXTRACT(EPOCH FROM (NOW()-s.created_at))/3600)::int age_hours,
      CASE WHEN s.expiry_date<CURRENT_DATE THEN 'EXPIRED' WHEN s.expiry_date<=CURRENT_DATE+1 THEN 'NEAR_EXPIRY' WHEN s.expiry_date IS NULL THEN 'NO_EXPIRY' ELSE 'AGING' END alert
      FROM user_stock_items s JOIN products p ON p.id=s.product_id JOIN users u ON u.id=s.holder_user_id JOIN branches b ON b.id=s.branch_id
      WHERE s.status='IN_STOCK' AND ($1::int IS NULL OR b.district_id=$1) AND (s.created_at<NOW()-INTERVAL '24 hours' OR s.expiry_date<=CURRENT_DATE+1 OR s.expiry_date IS NULL)
      ORDER BY s.expiry_date ASC NULLS LAST,s.created_at LIMIT 100`,[f.districtId??null]),
    pool.query(`WITH accepted AS(SELECT p.id FROM pickup_batches p JOIN branches b ON b.id=p.branch_id WHERE p.pickup_date BETWEEN $1::date AND $2::date AND p.food_safety_passed AND NOT p.no_goods_flag AND ($3::int IS NULL OR b.district_id=$3)), received AS(SELECT COALESCE(SUM(quantity_pcs),0)::bigint pcs FROM pickup_items WHERE pickup_batch_id IN(SELECT id FROM accepted) AND NOT is_rejected), sent AS(SELECT COALESCE(SUM(di.quantity_pcs),0)::bigint pcs FROM delivery_items di JOIN user_stock_items s ON s.id=di.stock_item_id JOIN deliveries d ON d.id=di.delivery_id WHERE s.pickup_batch_id IN(SELECT id FROM accepted) AND d.delivery_date<=$2::date) SELECT received.pcs received,sent.pcs delivered FROM received,sent`,values),
    pool.query(`SELECT (SELECT COUNT(*) FROM branches WHERE is_active AND ($1::int IS NULL OR district_id=$1)) branches,(SELECT COUNT(*) FROM products WHERE NOT is_verified AND merged_into_id IS NULL) unverified`,[f.districtId??null])
  ]);
  const t=totals.rows[0]; const accepted=Number(cohort.rows[0].received);
  return { totals:{grams:Number(t.grams),pieces:Number(t.pieces),people:Number(t.people),households:Number(t.households),co2:Number((Number(t.grams)/1000*1.9).toFixed(2)),completion:accepted?Number((Number(cohort.rows[0].delivered)/accepted*100).toFixed(1)):null}, categories:categories.rows[0],districts:districts.rows,branches:branches.rows,aging:aging.rows,counts:counts.rows[0],cohort:cohort.rows[0] };
}
