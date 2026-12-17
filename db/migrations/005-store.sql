ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'STORE_STAFF';
ALTER TABLE branches ADD COLUMN branch_phone varchar(20);
ALTER TABLE users ADD COLUMN branch_id uuid REFERENCES branches(id),
  ADD CONSTRAINT store_account_branch CHECK ((role::text='STORE_STAFF') = (branch_id IS NOT NULL));
CREATE INDEX users_branch_idx ON users(branch_id) WHERE branch_id IS NOT NULL;

CREATE TABLE branch_staffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES branches(id),
  staff_name varchar(150) NOT NULL,
  staff_phone varchar(20) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE(branch_id,id)
);
ALTER TABLE evidence_photos DROP CONSTRAINT evidence_photos_purpose_check,
  ADD COLUMN branch_id uuid REFERENCES branches(id),
  ADD CHECK (purpose IN ('pickup','delivery','declaration')),
  ADD CHECK ((purpose='declaration') = (branch_id IS NOT NULL)),
  ADD UNIQUE(branch_id,id);

CREATE TABLE store_declarations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES branches(id),
  created_by uuid NOT NULL REFERENCES users(id),
  staff_id uuid NOT NULL,
  FOREIGN KEY(branch_id,staff_id) REFERENCES branch_staffs(branch_id,id),
  photo_id uuid NOT NULL UNIQUE,
  FOREIGN KEY(branch_id,photo_id) REFERENCES evidence_photos(branch_id,id),
  mode text NOT NULL CHECK(mode IN ('ITEMIZED','SUMMARY')),
  total_pcs int NOT NULL CHECK(total_pcs BETWEEN 1 AND 100000),
  declared_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Bangkok')::date,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'READY_FOR_PICKUP' CHECK(status IN ('READY_FOR_PICKUP','PICKED_UP','RETURNED_REJECTED')),
  pickup_batch_id uuid UNIQUE REFERENCES pickup_batches(id),
  CHECK ((status='READY_FOR_PICKUP') = (pickup_batch_id IS NULL))
);
CREATE UNIQUE INDEX store_ready_day ON store_declarations(branch_id,declared_on) WHERE status='READY_FOR_PICKUP';
CREATE INDEX store_history ON store_declarations(branch_id,created_at DESC);
CREATE TABLE store_declaration_items (
  declaration_id uuid REFERENCES store_declarations(id) NOT NULL,
  product_id uuid REFERENCES products(id) NOT NULL,
  quantity_pcs int NOT NULL CHECK(quantity_pcs BETWEEN 1 AND 100000),
  rejected_pcs int NOT NULL DEFAULT 0 CHECK(rejected_pcs BETWEEN 0 AND quantity_pcs),
  rejection_status text GENERATED ALWAYS AS (CASE WHEN rejected_pcs>0 THEN 'RETURNED_REJECTED' END) STORED,
  PRIMARY KEY(declaration_id,product_id)
);
