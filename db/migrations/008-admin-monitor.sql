CREATE TABLE admin_monitor_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_id uuid UNIQUE,
  category text NOT NULL CHECK (category IN ('AUDIT','ACTIVITY','SECURITY')),
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  district_id smallint,
  branch_ids uuid[] NOT NULL DEFAULT '{}',
  entity_type text,
  entity_id text,
  idempotency_key uuid,
  reason text,
  before_data jsonb,
  after_data jsonb,
  details jsonb,
  ip_address inet,
  user_agent varchar(350),
  CHECK (category <> 'AUDIT' OR NULLIF(btrim(reason),'') IS NOT NULL)
);

CREATE TRIGGER monitor_no_update BEFORE UPDATE ON admin_monitor_logs
  FOR EACH ROW EXECUTE FUNCTION protect_audit_log();

CREATE INDEX monitor_time ON admin_monitor_logs(created_at DESC,id DESC);
CREATE INDEX monitor_category_time ON admin_monitor_logs(category,created_at DESC,id DESC);
CREATE INDEX monitor_action_time ON admin_monitor_logs(action,created_at DESC,id DESC);
CREATE INDEX monitor_district_time ON admin_monitor_logs(district_id,created_at DESC,id DESC);
CREATE INDEX monitor_district_category_time ON admin_monitor_logs(district_id,category,created_at DESC,id DESC);
CREATE INDEX monitor_actor_time ON admin_monitor_logs(actor_id,created_at DESC,id DESC);
CREATE INDEX monitor_branches ON admin_monitor_logs USING gin(branch_ids);
CREATE INDEX monitor_entity ON admin_monitor_logs(entity_id,created_at DESC);

-- Copy only fields needed for investigation. Nested batches/items use the same allowlist.
CREATE FUNCTION monitor_snapshot(input jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE STRICT AS $$
BEGIN
  CASE jsonb_typeof(input)
    WHEN 'object' THEN RETURN (
      SELECT coalesce(jsonb_object_agg(key,monitor_snapshot(value)),'{}'::jsonb)
      FROM jsonb_each(input)
      WHERE key = ANY(ARRAY[
        'parent','items','id','product_id','branch_id','district_id','subdistrict_id','community_id',
        'sourceId','targetId','barcodeAliases','barcode','product_name','category_id','default_weight_grams',
        'has_branch_phone','is_verified','merged_into_id','image_id','is_active','branch_code','branch_name','name_th','village_no',
        'latitude','longitude','role','sort_order','mode','status','revision','total_pcs','quantity_pcs',
        'rejected_pcs','weight_per_unit_grams','total_weight_grams','total_pieces','vulnerable_people_count',
        'households_count','pickup_date','delivery_date','transferred_at','no_goods_flag','food_safety_passed',
        'batchCode','addedPieces','rejected','toUserId','totalPieces','totalWeightGrams','deliveryCode'
      ])
    );
    WHEN 'array' THEN RETURN (
      SELECT coalesce(jsonb_agg(monitor_snapshot(value) ORDER BY position),'[]'::jsonb)
      FROM jsonb_array_elements(input) WITH ORDINALITY AS entry(value,position)
    );
    ELSE RETURN input;
  END CASE;
END
$$;

CREATE FUNCTION monitor_copy_audit(event audit_logs, historical boolean) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  kind text := 'AUDIT';
  event_action text := event.action;
  event_id uuid;
  area smallint;
  branches uuid[] := '{}';
  request_key uuid;
  no_goods boolean;
BEGIN
  IF event.action IN ('CREATE_PICKUP','TRANSFER_STOCK','DELIVER_CHECKOUT','STORE_DECLARE')
    OR (NOT historical AND NULLIF(btrim(event.reason),'') IS NULL) THEN
    kind := 'ACTIVITY';
  END IF;
  IF event.entity_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    event_id := event.entity_id::uuid;
  END IF;

  IF event.entity_type = 'pickup_batches' THEN
    SELECT b.district_id,ARRAY[p.branch_id],p.idempotency_key,p.no_goods_flag
    INTO area,branches,request_key,no_goods
    FROM pickup_batches p JOIN branches b ON b.id=p.branch_id WHERE p.id=event_id;
    IF kind='ACTIVITY' AND no_goods THEN event_action := 'RECORD_NO_GOODS'; END IF;
  ELSIF event.entity_type = 'deliveries' THEN
    SELECT d.district_id,d.idempotency_key INTO area,request_key FROM deliveries d WHERE d.id=event_id;
    SELECT array_agg(DISTINCT i.branch_id),
      CASE WHEN bool_and(b.district_id=area) THEN area ELSE NULL END
    INTO branches,area
    FROM delivery_items i JOIN branches b ON b.id=i.branch_id WHERE i.delivery_id=event_id;
  ELSIF event.entity_type = 'stock_transfers' THEN
    SELECT t.idempotency_key INTO request_key FROM stock_transfers t WHERE t.id=event_id;
    SELECT CASE WHEN count(DISTINCT b.district_id)=1 THEN min(b.district_id) END,array_agg(DISTINCT s.branch_id)
    INTO area,branches
    FROM stock_transfer_items i JOIN user_stock_items s ON s.id=i.source_stock_item_id
    JOIN branches b ON b.id=s.branch_id WHERE i.transfer_id=event_id;
    IF NOT EXISTS (
      SELECT 1 FROM stock_transfers t JOIN users u ON u.id=t.to_user_id
      WHERE t.id=event_id AND (u.district_id=area OR u.role='PROVINCE_ADMIN')
    ) THEN area := NULL; END IF;
  ELSIF event.entity_type IN ('branch','branches','store_declarations','branch_staffs','user') THEN
    IF event.entity_type IN ('branch','branches') THEN
      SELECT b.district_id,ARRAY[b.id] INTO area,branches FROM branches b WHERE b.id=event_id;
    ELSIF event.entity_type='store_declarations' THEN
      SELECT b.district_id,ARRAY[b.id] INTO area,branches FROM store_declarations d JOIN branches b ON b.id=d.branch_id WHERE d.id=event_id;
    ELSIF event.entity_type='branch_staffs' THEN
      SELECT b.district_id,ARRAY[b.id] INTO area,branches FROM branch_staffs s JOIN branches b ON b.id=s.branch_id WHERE s.id=event_id;
    ELSE
      SELECT u.district_id,array_remove(ARRAY[u.branch_id],NULL) INTO area,branches FROM users u WHERE u.id=event_id;
    END IF;
  ELSIF event.entity_type IN ('community','subdistrict') THEN
    area := (event.after_data->>'district_id')::smallint;
    IF event.entity_type='community' THEN
      SELECT s.district_id INTO area FROM communities c JOIN subdistricts s ON s.id=c.subdistrict_id WHERE c.id=event_id;
    END IF;
  END IF;

  -- Scope changes and older events with uncertain historical scope go to province review.
  IF historical OR (event.before_data ? 'district_id' AND event.after_data ? 'district_id'
      AND event.before_data->>'district_id' IS DISTINCT FROM event.after_data->>'district_id')
    OR (event.entity_type='user' AND event.before_data ? 'branch_id' AND event.after_data ? 'branch_id'
      AND event.before_data->>'branch_id' IS DISTINCT FROM event.after_data->>'branch_id')
    OR (event.entity_type='deliveries' AND event.before_data->'parent'->>'district_id'
      IS DISTINCT FROM event.after_data->'parent'->>'district_id')
  THEN area := NULL; END IF;

  INSERT INTO admin_monitor_logs(audit_id,category,action,created_at,actor_id,district_id,branch_ids,
    entity_type,entity_id,idempotency_key,reason,before_data,after_data,details)
  VALUES(event.id,kind,event_action,event.created_at,event.actor_id,area,coalesce(branches,'{}'),
    event.entity_type,event.entity_id,request_key,CASE WHEN kind='AUDIT' THEN
      coalesce(nullif(btrim(event.reason),''),'รายการย้อนหลังไม่มีเหตุผลที่บันทึกไว้')
    ELSE NULL END,
    monitor_snapshot(event.before_data),monitor_snapshot(event.after_data),
    CASE WHEN historical THEN '{"historical":true}'::jsonb ELSE NULL END);
END
$$;

CREATE FUNCTION monitor_after_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM monitor_copy_audit(NEW,false);
  RETURN NEW;
END
$$;
CREATE TRIGGER monitor_audit_insert AFTER INSERT ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION monitor_after_audit();
SELECT monitor_copy_audit(a,true) FROM audit_logs a;
