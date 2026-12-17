-- Saraburi Food Surplus (สระบุรีฟู้ดเซอร์พลัส)
-- PostgreSQL 16+ Schema DDL

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. พื้นที่จังหวัดสระบุรี (13 อำเภอ / ตำบล / ชุมชน-หมู่บ้าน)
CREATE TABLE IF NOT EXISTS districts (
    id SMALLINT PRIMARY KEY,
    name_th VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS subdistricts (
    id INTEGER PRIMARY KEY,
    district_id SMALLINT NOT NULL REFERENCES districts(id),
    name_th VARCHAR(100) NOT NULL,
    UNIQUE (district_id, name_th)
);

CREATE TABLE IF NOT EXISTS communities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subdistrict_id INTEGER NOT NULL REFERENCES subdistricts(id),
    village_no VARCHAR(20),
    name_th VARCHAR(150) NOT NULL,
    full_label VARCHAR(250) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 2. หมวดหมู่สินค้า 7 ประเภทตามแบบฟอร์มจังหวัดสระบุรี
CREATE TABLE IF NOT EXISTS product_categories (
    id SMALLINT PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name_th VARCHAR(100) NOT NULL,
    short_name_th VARCHAR(50) NOT NULL,
    sort_order SMALLINT NOT NULL
);

-- 3. บทบาทและเครือข่ายผู้ใช้งาน
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('RECEIVER', 'SENDER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE network_type AS ENUM ('พชอ.', 'พชต.', 'อพม.', 'ผญบ.', 'อสม.', 'รพ.สต.', 'อบต./เทศบาล', 'จังหวัด', 'อื่นๆ');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE stock_status AS ENUM ('IN_STOCK', 'TRANSFERRED_OUT', 'DELIVERED', 'RETURNED_REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    short_name VARCHAR(80) NOT NULL,
    phone_hash VARCHAR(128) UNIQUE,
    role user_role NOT NULL,
    role_label VARCHAR(80) NOT NULL,
    network_affiliation network_type NOT NULL,
    district_id SMALLINT REFERENCES districts(id),
    subdistrict_id INTEGER REFERENCES subdistricts(id),
    area_label VARCHAR(100) NOT NULL,
    avatar_char VARCHAR(4) NOT NULL,
    avatar_color VARCHAR(40) NOT NULL DEFAULT 'bg-[#008060]',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ฐานข้อมูลสินค้า (Product Master)
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    barcode VARCHAR(64) NOT NULL UNIQUE,
    product_name VARCHAR(200) NOT NULL,
    category_id SMALLINT NOT NULL REFERENCES product_categories(id),
    default_weight_grams INTEGER NOT NULL CHECK (default_weight_grams > 0 AND default_weight_grams <= 50000),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(id),
    verified_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. สาขา 7-Eleven ในจังหวัดสระบุรี (104 สาขาใน 13 อำเภอ)
CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_code VARCHAR(20) NOT NULL UNIQUE,
    branch_name VARCHAR(150) NOT NULL,
    district_id SMALLINT NOT NULL REFERENCES districts(id),
    subdistrict_id INTEGER REFERENCES subdistricts(id),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. ล็อตการรับสินค้า (Flow 1: รับของ ตรวจ Food Safety ถ่ายรูป)
CREATE TABLE IF NOT EXISTS pickup_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_code VARCHAR(40) NOT NULL UNIQUE,
    branch_id UUID NOT NULL REFERENCES branches(id),
    receiver_id UUID NOT NULL REFERENCES users(id),
    pickup_date DATE NOT NULL DEFAULT CURRENT_DATE,
    no_goods_flag BOOLEAN NOT NULL DEFAULT FALSE,
    check_packaging BOOLEAN NOT NULL DEFAULT FALSE,
    check_expiry BOOLEAN NOT NULL DEFAULT FALSE,
    check_storage BOOLEAN NOT NULL DEFAULT FALSE,
    food_safety_passed BOOLEAN GENERATED ALWAYS AS (
        CASE WHEN no_goods_flag THEN TRUE
             ELSE (check_packaging AND check_expiry AND check_storage)
        END
    ) STORED,
    photo_url TEXT,
    note TEXT,
    idempotency_key UUID NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pickup_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pickup_batch_id UUID NOT NULL REFERENCES pickup_batches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    category_id SMALLINT NOT NULL REFERENCES product_categories(id),
    quantity_pcs INTEGER NOT NULL CHECK (quantity_pcs > 0),
    weight_per_unit_grams INTEGER NOT NULL CHECK (weight_per_unit_grams > 0),
    total_weight_grams INTEGER GENERATED ALWAYS AS (quantity_pcs * weight_per_unit_grams) STORED,
    is_rejected BOOLEAN NOT NULL DEFAULT FALSE,
    reject_reason TEXT
);

-- 7. คลังสต็อกรายบุคคล (Flow 2: Personal Mobile Stock)
CREATE TABLE IF NOT EXISTS user_stock_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holder_user_id UUID NOT NULL REFERENCES users(id),
    origin_receiver_id UUID NOT NULL REFERENCES users(id),
    pickup_batch_id UUID NOT NULL REFERENCES pickup_batches(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    product_id UUID NOT NULL REFERENCES products(id),
    category_id SMALLINT NOT NULL REFERENCES product_categories(id),
    quantity_pcs INTEGER NOT NULL CHECK (quantity_pcs >= 0),
    weight_per_unit_grams INTEGER NOT NULL CHECK (weight_per_unit_grams > 0),
    total_weight_grams INTEGER GENERATED ALWAYS AS (quantity_pcs * weight_per_unit_grams) STORED,
    expiry_date DATE,
    status stock_status NOT NULL DEFAULT 'IN_STOCK',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_in_stock_positive CHECK (status <> 'IN_STOCK' OR quantity_pcs > 0)
);

-- 8. ประวัติการโอนสต็อกระหว่างผู้รับกับผู้ส่ง
CREATE TABLE IF NOT EXISTS stock_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_user_id UUID NOT NULL REFERENCES users(id),
    to_user_id UUID NOT NULL REFERENCES users(id),
    total_pieces INTEGER NOT NULL CHECK (total_pieces > 0),
    total_weight_grams INTEGER NOT NULL CHECK (total_weight_grams > 0),
    note TEXT,
    idempotency_key UUID NOT NULL UNIQUE,
    transferred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_different_users CHECK (from_user_id <> to_user_id)
);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_id UUID NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
    source_stock_item_id UUID NOT NULL REFERENCES user_stock_items(id),
    target_stock_item_id UUID NOT NULL REFERENCES user_stock_items(id),
    product_id UUID NOT NULL REFERENCES products(id),
    quantity_pcs INTEGER NOT NULL CHECK (quantity_pcs > 0),
    weight_per_unit_grams INTEGER NOT NULL CHECK (weight_per_unit_grams > 0),
    total_weight_grams INTEGER GENERATED ALWAYS AS (quantity_pcs * weight_per_unit_grams) STORED
);

-- 9. การส่งมอบและรายการที่ถูกตัดสต็อกให้กลุ่มเปราะบาง
CREATE TABLE IF NOT EXISTS deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_code VARCHAR(40) NOT NULL UNIQUE,
    deliverer_id UUID NOT NULL REFERENCES users(id),
    delivery_date DATE NOT NULL DEFAULT CURRENT_DATE,
    district_id SMALLINT NOT NULL REFERENCES districts(id),
    subdistrict_id INTEGER REFERENCES subdistricts(id),
    community_id UUID REFERENCES communities(id),
    community_name_snapshot VARCHAR(250) NOT NULL,
    vulnerable_people_count INTEGER NOT NULL CHECK (vulnerable_people_count > 0),
    households_count INTEGER NOT NULL CHECK (households_count > 0),
    photo_url TEXT,
    note TEXT,
    idempotency_key UUID NOT NULL UNIQUE,
    delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
    stock_item_id UUID NOT NULL REFERENCES user_stock_items(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    origin_receiver_id UUID NOT NULL REFERENCES users(id),
    product_id UUID NOT NULL REFERENCES products(id),
    category_id SMALLINT NOT NULL REFERENCES product_categories(id),
    quantity_pcs INTEGER NOT NULL CHECK (quantity_pcs > 0),
    weight_per_unit_grams INTEGER NOT NULL CHECK (weight_per_unit_grams > 0),
    total_weight_grams INTEGER GENERATED ALWAYS AS (quantity_pcs * weight_per_unit_grams) STORED
);

-- 10. Audit Log (Append-Only)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id),
    action VARCHAR(60) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(100) NOT NULL,
    before_data JSONB,
    after_data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_branches_district ON branches(district_id);
CREATE INDEX IF NOT EXISTS idx_pickup_date_branch ON pickup_batches(pickup_date DESC, branch_id);
CREATE INDEX IF NOT EXISTS idx_stock_holder_active ON user_stock_items(holder_user_id, status) WHERE status = 'IN_STOCK';
CREATE INDEX IF NOT EXISTS idx_deliveries_date_district ON deliveries(delivery_date DESC, district_id);
CREATE INDEX IF NOT EXISTS idx_delivery_items_category ON delivery_items(delivery_id, category_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);
