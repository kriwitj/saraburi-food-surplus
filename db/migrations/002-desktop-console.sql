ALTER TYPE network_type ADD VALUE IF NOT EXISTS 'กำนัน';
ALTER TABLE products ADD COLUMN IF NOT EXISTS merged_into_id UUID REFERENCES products(id);
ALTER TABLE products ADD CONSTRAINT products_no_self_merge CHECK (merged_into_id IS NULL OR merged_into_id <> id);
ALTER TABLE pickup_batches ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE communities ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7);
ALTER TABLE communities ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7);
CREATE INDEX IF NOT EXISTS idx_products_pending ON products(is_verified) WHERE merged_into_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_stock_expiry ON user_stock_items(expiry_date) WHERE status='IN_STOCK';
CREATE OR REPLACE FUNCTION protect_audit_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Audit logs are append-only'; END;
$$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION protect_audit_log();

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
