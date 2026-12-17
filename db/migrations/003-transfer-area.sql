-- Attribute stock transfers to the receiving area, including operations by provincial admins.
CREATE OR REPLACE VIEW v_console_transactions AS
SELECT p.id, 'pickup'::text kind, p.batch_code code, p.pickup_date AS "day", p.created_at occurred_at,
 b.district_id, p.receiver_id actor_id, NULL::uuid target_id, u.full_name actor_name, ''::text target_name,
 ARRAY[p.branch_id] branch_ids, b.branch_name::text branch_names,
 CASE WHEN p.no_goods_flag THEN 'NO_GOODS' WHEN p.food_safety_passed THEN 'RECEIVED' ELSE 'REJECTED' END status,
 COALESCE(i.pieces,0)::integer pieces, COALESCE(i.grams,0)::bigint grams, COALESCE(p.note,'') note, p.revision
FROM pickup_batches p JOIN branches b ON b.id=p.branch_id JOIN users u ON u.id=p.receiver_id
LEFT JOIN LATERAL (SELECT SUM(quantity_pcs) pieces,SUM(total_weight_grams) grams FROM pickup_items WHERE pickup_batch_id=p.id) i ON TRUE
UNION ALL
SELECT t.id,'transfer',t.id::text,(t.transferred_at AT TIME ZONE 'Asia/Bangkok')::date,t.transferred_at,
 COALESCE(v.district_id,u.district_id),t.from_user_id,t.to_user_id,u.full_name,v.full_name,
 COALESCE(i.branch_ids,ARRAY[]::uuid[]),COALESCE(i.branch_names,''),'TRANSFERRED',t.total_pieces,t.total_weight_grams::bigint,COALESCE(t.note,''),t.revision
FROM stock_transfers t JOIN users u ON u.id=t.from_user_id JOIN users v ON v.id=t.to_user_id
LEFT JOIN LATERAL (SELECT array_agg(DISTINCT s.branch_id) branch_ids,string_agg(DISTINCT b.branch_name,', ') branch_names FROM stock_transfer_items ti JOIN user_stock_items s ON s.id=ti.source_stock_item_id JOIN branches b ON b.id=s.branch_id WHERE ti.transfer_id=t.id) i ON TRUE
UNION ALL
SELECT d.id,'delivery',d.delivery_code,d.delivery_date,d.delivered_at,d.district_id,d.deliverer_id,NULL::uuid,u.full_name,''::text,
 COALESCE(i.branch_ids,ARRAY[]::uuid[]),COALESCE(i.branch_names,''),'DELIVERED',COALESCE(i.pieces,0)::integer,COALESCE(i.grams,0)::bigint,COALESCE(d.note,''),d.revision
FROM deliveries d JOIN users u ON u.id=d.deliverer_id
LEFT JOIN LATERAL (SELECT array_agg(DISTINCT di.branch_id) branch_ids,string_agg(DISTINCT b.branch_name,', ') branch_names,SUM(di.quantity_pcs) pieces,SUM(di.total_weight_grams) grams FROM delivery_items di JOIN branches b ON b.id=di.branch_id WHERE di.delivery_id=d.id) i ON TRUE;
