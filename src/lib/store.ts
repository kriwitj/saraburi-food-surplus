import { reconcileDeclaration } from './handover';
import { randomUUID } from 'node:crypto';
import { getPool, isDatabaseConfigured } from './db';
import {
  type DailyActivity,
  type BranchItem,
  type CategoryCode,
  type CommunityItem,
  type DeliveryReportRow,
  type PickupLogRow,
  type ProductMaster,
  type StockItemView,
  type UserProfile,
  calculateCO2SavedKg,
  getCategoryByCode,
  getCategoryById,
} from './types';

interface DemoDatabase {
  users: UserProfile[];
  products: ProductMaster[];
  branches: BranchItem[];
  communities: CommunityItem[];
  stocks: StockItemView[];
  reports: DeliveryReportRow[];
  pickupLogs: PickupLogRow[];
  idempotencyKeys: Map<string, unknown>;
}

declare global {
  var __sfsDemoDb: DemoDatabase | undefined;
}

function formatThaiDate(date = new Date()): string {
  return date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function createInitialDemoDb(): DemoDatabase {
  const users: UserProfile[] = [
    {
      id: '22222222-2222-2222-2222-222222222001',
      code: 'userA',
      shortName: 'สมชาย (ผู้รับ)',
      fullName: 'คุณสมชาย ใจดี',
      role: 'BOTH',
      roleLabel: 'พชต./ผู้รับ',
      networkAffiliation: 'พชต.',
      districtId: 7,
      areaLabel: 'อ.ดอนพุด',
      avatarChar: 'ส',
      avatarColor: 'bg-[#008060]',
    },
    {
      id: '22222222-2222-2222-2222-222222222002',
      code: 'userB',
      shortName: 'สมหญิง (ผู้ส่ง)',
      fullName: 'ผู้ใหญ่สมหญิง รักถิ่น',
      role: 'SENDER',
      roleLabel: 'ผญบ./ผู้ส่ง',
      networkAffiliation: 'ผญบ.',
      districtId: 7,
      areaLabel: 'ต.ดอนพุด',
      avatarChar: 'ญ',
      avatarColor: 'bg-[#F58220]',
    },
    {
      id: '22222222-2222-2222-2222-222222222003',
      code: 'userC',
      shortName: 'แอดมินจังหวัด',
      fullName: 'แอดมินสำนักงานจังหวัดสระบุรี',
      role: 'PROVINCE_ADMIN',
      roleLabel: 'Admin จังหวัด',
      networkAffiliation: 'จังหวัด',
      districtId: null,
      areaLabel: 'ทั้ง 13 อำเภอ',
      avatarChar: 'จ',
      avatarColor: 'bg-indigo-600',
    },
  ];

  const products: ProductMaster[] = [
    { id: '33333333-3333-3333-3333-333333333001', barcode: '885012311001', name: 'แซนด์วิชแฮมชีส 7-Fresh', categoryCode: 'bakery', categoryId: 2, weightGrams: 110, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333002', barcode: '885012311002', name: 'นมจืดเมจิ พาสเจอร์ไรส์ 200 มล.', categoryCode: 'dairy', categoryId: 1, weightGrams: 200, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333003', barcode: '885012311003', name: 'อกไก่นุ่ม CP รสพริกไทยดำ', categoryCode: 'meat', categoryId: 4, weightGrams: 90, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333004', barcode: '885012311004', name: 'กล้วยหอมทองคัดพิเศษ (1 ลูก)', categoryCode: 'produce', categoryId: 5, weightGrams: 120, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333005', barcode: '885012311005', name: 'น้ำดื่มเซเว่นซีเล็ค 600 มล.', categoryCode: 'beverage', categoryId: 3, weightGrams: 600, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333006', barcode: '885012311006', name: 'ข้าวผัดปู EZYGO กล่องแช่เย็น', categoryCode: 'other', categoryId: 6, weightGrams: 280, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333007', barcode: '885012311007', name: 'กากกาแฟสด All Café (ถุง)', categoryCode: 'coffee', categoryId: 7, weightGrams: 500, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333008', barcode: '885012311008', name: 'ขนมปังไส้สังขยาใบเตย เลอแปง', categoryCode: 'bakery', categoryId: 2, weightGrams: 85, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333009', barcode: '885012311009', name: 'นมเปรี้ยวบีทาเก้น 140 มล.', categoryCode: 'dairy', categoryId: 1, weightGrams: 140, isVerified: true },
    { id: '33333333-3333-3333-3333-333333333010', barcode: '885012311010', name: 'ไส้กรอกคอกเทล CP 120 กรัม', categoryCode: 'meat', categoryId: 4, weightGrams: 120, isVerified: true },
  ];

  const branches: BranchItem[] = [
    { id: '44444444-4444-4444-4444-444444444001', branchCode: '04521', branchName: '7-Eleven สาขาดอนพุด', districtId: 7, districtName: 'อ.ดอนพุด', displayName: '7-Eleven สาขาดอนพุด (รหัส 04521)' },
    { id: '44444444-4444-4444-4444-444444444002', branchCode: '03892', branchName: '7-Eleven สาขาตลาดหนองแซง', districtId: 5, districtName: 'อ.หนองแซง', displayName: '7-Eleven สาขาตลาดหนองแซง (รหัส 03892)' },
    { id: '44444444-4444-4444-4444-444444444003', branchCode: '06114', branchName: '7-Eleven สาขาเฉลิมพระเกียรติ', districtId: 13, districtName: 'อ.เฉลิมพระเกียรติ', displayName: '7-Eleven สาขาเฉลิมพระเกียรติ (รหัส 06114)' },
    { id: '44444444-4444-4444-4444-444444444004', branchCode: '02910', branchName: '7-Eleven สาขาหน้าพระลาน', districtId: 13, districtName: 'อ.เฉลิมพระเกียรติ', displayName: '7-Eleven สาขาหน้าพระลาน (รหัส 02910)' },
    { id: '44444444-4444-4444-4444-444444444005', branchCode: '05102', branchName: '7-Eleven สาขาเสาไห้', districtId: 10, districtName: 'อ.เสาไห้', displayName: '7-Eleven สาขาเสาไห้ (รหัส 05102)' },
    { id: '44444444-4444-4444-4444-444444444006', branchCode: '01988', branchName: '7-Eleven สาขาแก่งคอย', districtId: 2, districtName: 'อ.แก่งคอย', displayName: '7-Eleven สาขาแก่งคอย (รหัส 01988)' },
  ];

  const communities: CommunityItem[] = [
    { id: '11111111-1111-1111-1111-111111111001', districtId: 7, fullLabel: 'บ.หนองกะทะ ม.1 ต.ดอนพุด อ.ดอนพุด' },
    { id: '11111111-1111-1111-1111-111111111002', districtId: 7, fullLabel: 'บ.ดอนพุด ม.2 ต.ดอนพุด อ.ดอนพุด' },
    { id: '11111111-1111-1111-1111-111111111003', districtId: 5, fullLabel: 'หมู่ 1 ต.หนองหัวโพ อ.หนองแซง' },
    { id: '11111111-1111-1111-1111-111111111004', districtId: 13, fullLabel: 'หมู่ 4 ต.เขาดินพัฒนา อ.เฉลิมพระเกียรติ' },
    { id: '11111111-1111-1111-1111-111111111005', districtId: 10, fullLabel: 'ชุมชนวัดสมุหประดิษฐาราม อ.เสาไห้' },
    { id: '11111111-1111-1111-1111-111111111006', districtId: 7, fullLabel: 'ศูนย์พัฒนาคุณภาพชีวิตผู้สูงอายุ ต.ดอนพุด' },
  ];

  const stocks: StockItemView[] = [
    {
      id: '55555555-5555-5555-5555-555555555001',
      holderUserId: '22222222-2222-2222-2222-222222222001',
      originReceiverId: '22222222-2222-2222-2222-222222222001',
      originReceiverName: 'คุณสมชาย ใจดี (พชต.)',
      branchId: '44444444-4444-4444-4444-444444444001',
      branchName: '7-Eleven สาขาดอนพุด (รหัส 04521)',
      productId: '33333333-3333-3333-3333-333333333001',
      barcode: '885012311001',
      productName: 'แซนด์วิชแฮมชีส 7-Fresh',
      categoryCode: 'bakery',
      categoryId: 2,
      quantityPcs: 4,
      weightPerUnitGrams: 110,
      totalWeightGrams: 440,
      receivedAt: '12 ธ.ค. 2569 08:15',
    },
    {
      id: '55555555-5555-5555-5555-555555555002',
      holderUserId: '22222222-2222-2222-2222-222222222001',
      originReceiverId: '22222222-2222-2222-2222-222222222001',
      originReceiverName: 'คุณสมชาย ใจดี (พชต.)',
      branchId: '44444444-4444-4444-4444-444444444001',
      branchName: '7-Eleven สาขาดอนพุด (รหัส 04521)',
      productId: '33333333-3333-3333-3333-333333333002',
      barcode: '885012311002',
      productName: 'นมจืดเมจิ พาสเจอร์ไรส์ 200 มล.',
      categoryCode: 'dairy',
      categoryId: 1,
      quantityPcs: 3,
      weightPerUnitGrams: 200,
      totalWeightGrams: 600,
      receivedAt: '12 ธ.ค. 2569 08:15',
    },
    {
      id: '55555555-5555-5555-5555-555555555003',
      holderUserId: '22222222-2222-2222-2222-222222222001',
      originReceiverId: '22222222-2222-2222-2222-222222222001',
      originReceiverName: 'คุณสมชาย ใจดี (พชต.)',
      branchId: '44444444-4444-4444-4444-444444444001',
      branchName: '7-Eleven สาขาดอนพุด (รหัส 04521)',
      productId: '33333333-3333-3333-3333-333333333004',
      barcode: '885012311004',
      productName: 'กล้วยหอมทองคัดพิเศษ (1 ลูก)',
      categoryCode: 'produce',
      categoryId: 5,
      quantityPcs: 2,
      weightPerUnitGrams: 120,
      totalWeightGrams: 240,
      receivedAt: '12 ธ.ค. 2569 08:15',
    },
    {
      id: '55555555-5555-5555-5555-555555555004',
      holderUserId: '22222222-2222-2222-2222-222222222002',
      originReceiverId: '22222222-2222-2222-2222-222222222001',
      originReceiverName: 'คุณสมชาย ใจดี (พชต.)',
      branchId: '44444444-4444-4444-4444-444444444001',
      branchName: '7-Eleven สาขาดอนพุด (รหัส 04521)',
      productId: '33333333-3333-3333-3333-333333333008',
      barcode: '885012311008',
      productName: 'ขนมปังไส้สังขยาใบเตย เลอแปง',
      categoryCode: 'bakery',
      categoryId: 2,
      quantityPcs: 2,
      weightPerUnitGrams: 85,
      totalWeightGrams: 170,
      receivedAt: '11 ธ.ค. 2569 17:30',
    },
  ];

  const reports: DeliveryReportRow[] = [
    {
      id: '66666666-6666-6666-6666-666666666001',
      deliveryCode: 'TX-2569-001',
      date: '10 ธ.ค. 2569',
      districtId: 7,
      districtName: 'อ.ดอนพุด',
      branch: '7-Eleven สาขาดอนพุด (รหัส 04521)',
      weights: { dairy: 400, bakery: 550, beverage: 0, meat: 360, produce: 240, other: 280, coffee: 0 },
      totalPieces: 14,
      receiver: 'คุณสมชาย ใจดี (พชต.)',
      deliverer: 'ผู้ใหญ่สมหญิง รักถิ่น (ผญบ.)',
      totalWeight: 1830,
      totalWeightKg: 1.83,
      co2SavedKg: calculateCO2SavedKg(1830),
      vulnerablePeople: 8,
      households: 5,
      community: 'บ.หนองกะทะ ม.1 ต.ดอนพุด อ.ดอนพุด',
      note: 'ผ่านเกณฑ์ Food Safety ครบถ้วน',
    },
    {
      id: '66666666-6666-6666-6666-666666666002',
      deliveryCode: 'TX-2569-002',
      date: '11 ธ.ค. 2569',
      districtId: 5,
      districtName: 'อ.หนองแซง',
      branch: '7-Eleven สาขาตลาดหนองแซง (รหัส 03892)',
      weights: { dairy: 600, bakery: 440, beverage: 1200, meat: 270, produce: 0, other: 560, coffee: 500 },
      totalPieces: 16,
      receiver: 'คุณวิชัย รักษ์ดี (อพม.)',
      deliverer: 'คุณวิชัย รักษ์ดี (อพม.)',
      totalWeight: 3570,
      totalWeightKg: 3.57,
      co2SavedKg: calculateCO2SavedKg(3570),
      vulnerablePeople: 12,
      households: 7,
      community: 'หมู่ 1 ต.หนองหัวโพ อ.หนองแซง',
      note: 'กากกาแฟส่งมอบกลุ่มเกษตรชุมชน',
    },
  ];

  return {
    users,
    products,
    branches,
    communities,
    stocks,
    reports,
    pickupLogs: [],
    idempotencyKeys: new Map(),
  };
}

function getDemoDb(): DemoDatabase {
  if (!globalThis.__sfsDemoDb) {
    globalThis.__sfsDemoDb = createInitialDemoDb();
  }
  return globalThis.__sfsDemoDb;
}

export async function listUsers(): Promise<UserProfile[]> {
  if (!isDatabaseConfigured()) {
    return getDemoDb().users;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, code, short_name, full_name, branch_id, role, role_label, network_affiliation,
            district_id, subdistrict_id, area_label, avatar_char, avatar_color
     FROM users WHERE is_active = TRUE ORDER BY code ASC`
  );
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    shortName: r.short_name,
    fullName: r.full_name,
    role: r.role,
    branchId: r.branch_id,
    roleLabel: r.role_label,
    networkAffiliation: r.network_affiliation,
    districtId: r.district_id,
    subdistrictId: r.subdistrict_id,
    areaLabel: r.area_label,
    avatarChar: r.avatar_char,
    avatarColor: r.avatar_color,
  }));
}

export async function getUserById(userId: string): Promise<UserProfile | null> {
  const users = await listUsers();
  return users.find((u) => u.id === userId) ?? null;
}

export async function listProducts(): Promise<ProductMaster[]> {
  if (!isDatabaseConfigured()) {
    return getDemoDb().products;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT p.id, p.image_id, p.barcode, p.product_name, p.category_id, c.code AS category_code,
            p.default_weight_grams, p.is_verified, ARRAY(SELECT barcode FROM products a WHERE a.merged_into_id=p.id) aliases
     FROM products p
     JOIN product_categories c ON c.id = p.category_id
     WHERE p.merged_into_id IS NULL
     ORDER BY p.created_at DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    imageId: r.image_id,
    barcode: r.barcode,
    name: r.product_name,
    categoryCode: r.category_code,
    categoryId: r.category_id,
    weightGrams: r.default_weight_grams,
    isVerified: r.is_verified,
    aliases: r.aliases,
  }));
}

export async function createProduct(input: {
  barcode: string;
  name: string;
  categoryCode: CategoryCode;
  weightGrams: number;
  createdBy: string;
  imageId?:string|null;
}): Promise<ProductMaster> {
  const cat = getCategoryByCode(input.categoryCode);
  if (isDatabaseConfigured()) {
    const existing=(await listProducts()).find(p=>p.barcode===input.barcode||p.aliases?.includes(input.barcode));
    if(existing)return existing;
  }
  if (!isDatabaseConfigured()) {
    const db = getDemoDb();
    const existing = db.products.find((p) => p.barcode === input.barcode);
    if (existing) return existing;
    const created: ProductMaster = {
      id: randomUUID(),
      barcode: input.barcode,
      name: input.name,
      categoryCode: cat.code,
      categoryId: cat.id,
      weightGrams: input.weightGrams,
      isVerified: false,
    };
    db.products.unshift(created);
    return created;
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO products (barcode, product_name, category_id, default_weight_grams, is_verified, created_by, image_id)
     VALUES ($1, $2, $3, $4, FALSE, $5, $6)
     ON CONFLICT (barcode) DO UPDATE SET updated_at = NOW()
     RETURNING id, image_id, barcode, product_name, category_id, default_weight_grams, is_verified`,
    [input.barcode, input.name, cat.id, input.weightGrams, input.createdBy,input.imageId]
  );
  const r = rows[0];
  return {
    id: r.id,
    imageId: r.image_id,
    barcode: r.barcode,
    name: r.product_name,
    categoryCode: cat.code,
    categoryId: r.category_id,
    weightGrams: r.default_weight_grams,
    isVerified: r.is_verified,
  };
}

export async function listBranches(user: UserProfile): Promise<BranchItem[]> {
  if (!isDatabaseConfigured()) {
    return getDemoDb().branches;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT b.id, b.branch_code, b.branch_name, b.district_id, b.latitude, b.longitude, b.google_maps_url, d.name_th AS district_name,
       CASE WHEN $1 THEN b.branch_phone END branch_phone,
       coalesce(notices.pending,'[]'::json) pending
     FROM branches b
     JOIN districts d ON d.id=b.district_id
     LEFT JOIN LATERAL (
     SELECT json_agg(json_build_object(
         'id',sd.id,'revision',sd.revision,'stamp',to_char(sd.created_at AT TIME ZONE 'Asia/Bangkok','HH24:MI'),'mode',sd.mode,'total',sd.total_pcs,'photoUrl','/api/photos/'||sd.photo_id,
         'contact',CASE WHEN s.is_active THEN s.staff_name ELSE 'ติดต่อสาขา' END,
         'phone',CASE WHEN s.is_active THEN s.staff_phone END,
         'items',COALESCE((SELECT json_agg(row_to_json(lines)) FROM (
           SELECT coalesce(p.merged_into_id,p.id) AS "productId", sum(i.quantity_pcs)::int AS "quantityPcs"
           FROM store_declaration_items i JOIN products p ON p.id=i.product_id
           WHERE i.declaration_id=sd.id GROUP BY 1
         ) lines),'[]'::json)
       ) ORDER BY sd.created_at,sd.id) pending
       FROM store_declarations sd JOIN branch_staffs s ON s.id=sd.staff_id
       WHERE $1 AND sd.branch_id=b.id AND sd.status='READY_FOR_PICKUP'
         AND sd.declared_on=(now() AT TIME ZONE 'Asia/Bangkok')::date
     ) notices ON true
     WHERE b.is_active AND ($2 OR b.district_id=$3)
     ORDER BY b.branch_code ASC`,[user.role!=='SENDER',user.role==='PROVINCE_ADMIN',user.districtId]
  );
  return rows.map((r) => ({
    id: r.id,
    branchCode: r.branch_code,
    branchPhone: r.branch_phone,
    ready: r.pending[0] ?? null,
    pending: r.pending,
    branchName: r.branch_name,
    districtId: r.district_id,
    districtName: r.district_name,
    displayName: `${r.branch_name} (รหัส ${r.branch_code})`,
    latitude: r.latitude,
    longitude: r.longitude,
    googleMapsUrl: r.google_maps_url,
  }));
}

export async function listCommunities(): Promise<CommunityItem[]> {
  if (!isDatabaseConfigured()) {
    return getDemoDb().communities;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT c.id, s.district_id, c.full_label
     FROM communities c
     JOIN subdistricts s ON s.id = c.subdistrict_id
     WHERE c.is_active = TRUE
     ORDER BY c.full_label ASC`
  );
  return rows.map((r) => ({
    id: r.id,
    districtId: r.district_id,
    fullLabel: r.full_label,
  }));
}

// Pool connections use Asia/Bangkok. Aggregate recipients once per delivery,
// independently of the number of products and source branches.
export async function dailyActivity(userId: string): Promise<DailyActivity> {
  const { rows } = await getPool().query<DailyActivity>(`
    WITH drops AS (
      SELECT id, vulnerable_people_count, households_count
      FROM deliveries WHERE deliverer_id=$1 AND delivery_date=CURRENT_DATE
    )
    SELECT CURRENT_DATE::text AS day,
      (SELECT COALESCE(sum(i.quantity_pcs),0)::int
       FROM pickup_batches p JOIN pickup_items i ON i.pickup_batch_id=p.id
       WHERE p.receiver_id=$1 AND p.pickup_date=CURRENT_DATE
         AND p.food_safety_passed AND NOT p.no_goods_flag AND NOT i.is_rejected) AS "pickedUp",
      COALESCE(sum(t.total_pieces) FILTER (WHERE t.to_user_id=$1),0)::int AS "transferredIn",
      COALESCE(sum(t.total_pieces) FILTER (WHERE t.from_user_id=$1),0)::int AS "transferredOut",
      (SELECT COALESCE(sum(i.quantity_pcs),0)::int FROM drops d
       JOIN delivery_items i ON i.delivery_id=d.id) AS delivered,
      (SELECT COALESCE(sum(vulnerable_people_count),0)::int FROM drops) AS people,
      (SELECT COALESCE(sum(households_count),0)::int FROM drops) AS households
    FROM stock_transfers t
    WHERE (t.from_user_id=$1 OR t.to_user_id=$1)
      AND t.transferred_at>=CURRENT_DATE AND t.transferred_at<CURRENT_DATE+1
  `, [userId]);
  return rows[0];
}

export async function listUserStock(userId: string): Promise<StockItemView[]> {
  if (!isDatabaseConfigured()) {
    return getDemoDb().stocks.filter((s) => s.holderUserId === userId && s.quantityPcs > 0);
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT s.id, s.holder_user_id, s.origin_receiver_id,
            (rec.full_name || ' (' || rec.network_affiliation || ')') AS origin_receiver_name,
            s.branch_id, (b.branch_name || ' (รหัส ' || b.branch_code || ')') AS branch_name,
            s.product_id, p.image_id, p.barcode, p.product_name,
            c.code AS category_code, s.category_id,
            s.quantity_pcs, s.weight_per_unit_grams, s.total_weight_grams,
            TO_CHAR(s.created_at AT TIME ZONE 'Asia/Bangkok', 'DD/MM/YYYY HH24:MI') AS received_at
     FROM user_stock_items s
     JOIN products p ON p.id = s.product_id
     JOIN product_categories c ON c.id = s.category_id
     JOIN branches b ON b.id = s.branch_id
     JOIN users rec ON rec.id = s.origin_receiver_id
     WHERE s.holder_user_id = $1 AND s.status = 'IN_STOCK' AND s.quantity_pcs > 0
     ORDER BY s.created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    holderUserId: r.holder_user_id,
    originReceiverId: r.origin_receiver_id,
    originReceiverName: r.origin_receiver_name,
    branchId: r.branch_id,
    branchName: r.branch_name,
    productId: r.product_id,
    imageId: r.image_id,
    barcode: r.barcode,
    productName: r.product_name,
    categoryCode: r.category_code,
    categoryId: r.category_id,
    quantityPcs: r.quantity_pcs,
    weightPerUnitGrams: r.weight_per_unit_grams,
    totalWeightGrams: r.total_weight_grams,
    receivedAt: r.received_at,
  }));
}

export async function listUserStockCounts(): Promise<Record<string, number>> {
  if (!isDatabaseConfigured()) {
    const counts: Record<string, number> = {};
    for (const s of getDemoDb().stocks) {
      if (s.quantityPcs > 0) {
        counts[s.holderUserId] = (counts[s.holderUserId] ?? 0) + s.quantityPcs;
      }
    }
    return counts;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT holder_user_id, COALESCE(SUM(quantity_pcs), 0)::INTEGER AS total_pcs
     FROM user_stock_items WHERE status = 'IN_STOCK' GROUP BY holder_user_id`
  );
  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[r.holder_user_id] = r.total_pcs;
  }
  return counts;
}

export async function createPickupBatch(input: {
  receiver: UserProfile;
  declarationId?: string;
  declarationRevision?: number;
  branchId: string;
  noGoodsFlag: boolean;
  qualityAcknowledged?: boolean;
  checkPackaging: boolean;
  checkExpiry: boolean;
  checkStorage: boolean;
  photoUrl?: string;
  note?: string;
  idempotencyKey: string;
  items: Array<{ productId: string; quantityPcs: number; supplemental?:boolean; weightOverrideGrams?: number; expiryDate?: string }>;
}): Promise<{ batchId: string; batchCode: string; addedPieces: number; rejected: boolean }> {
  const allSafetyPassed = input.noGoodsFlag || (input.checkPackaging && input.checkExpiry && input.checkStorage);

  if (!isDatabaseConfigured()) {
    const db = getDemoDb();
    const cached = db.idempotencyKeys.get(`pickup:${input.idempotencyKey}`) as
      | { batchId: string; batchCode: string; addedPieces: number; rejected: boolean }
      | undefined;
    if (cached) return cached;

    const branch = db.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new Error('ไม่พบข้อมูลสาขา 7-Eleven');

    const batchId = randomUUID();
    const batchCode = `PK-2569-${String(db.pickupLogs.length + 1).padStart(4, '0')}`;
    let addedPieces = 0;
    let totalWeight = 0;

    if (!input.noGoodsFlag && allSafetyPassed) {
      for (const item of input.items) {
        const prod = db.products.find((p) => p.id === item.productId);
        if (!prod) throw new Error(`ไม่พบสินค้า (${item.productId})`);
        const unitWeight = item.weightOverrideGrams ?? prod.weightGrams;
        addedPieces += item.quantityPcs;
        totalWeight += unitWeight * item.quantityPcs;

        const existing = db.stocks.find(
          (s) =>
            s.holderUserId === input.receiver.id &&
            s.productId === prod.id &&
            s.branchId === branch.id &&
            s.weightPerUnitGrams === unitWeight
        );
        if (existing) {
          existing.quantityPcs += item.quantityPcs;
          existing.totalWeightGrams = existing.quantityPcs * existing.weightPerUnitGrams;
        } else {
          db.stocks.unshift({
            id: randomUUID(),
            holderUserId: input.receiver.id,
            originReceiverId: input.receiver.id,
            originReceiverName: `${input.receiver.fullName} (${input.receiver.networkAffiliation})`,
            branchId: branch.id,
            branchName: branch.displayName,
            productId: prod.id,
            barcode: prod.barcode,
            productName: prod.name,
            categoryCode: prod.categoryCode,
            categoryId: prod.categoryId,
            quantityPcs: item.quantityPcs,
            weightPerUnitGrams: unitWeight,
            totalWeightGrams: item.quantityPcs * unitWeight,
            receivedAt: formatThaiDate(),
          });
        }
      }
    }

    db.pickupLogs.unshift({
      id: batchId,
      batchCode,
      date: formatThaiDate(),
      branch: branch.displayName,
      receiver: `${input.receiver.fullName} (${input.receiver.networkAffiliation})`,
      noGoodsFlag: input.noGoodsFlag,
      foodSafetyPassed: allSafetyPassed,
      totalPieces: addedPieces,
      totalWeightGrams: totalWeight,
      note: input.noGoodsFlag
        ? input.note || 'ไม่มีสินค้า'
        : !allSafetyPassed
          ? input.note || 'ไม่ผ่านเกณฑ์ Food Safety — ส่งคืนร้าน 7-Eleven'
          : input.note || 'ผ่านเกณฑ์ Food Safety ครบถ้วน',
    });

    const result = { batchId, batchCode, addedPieces, rejected: !allSafetyPassed };
    db.idempotencyKeys.set(`pickup:${input.idempotencyKey}`, result);
    return result;
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [input.idempotencyKey]);
    const dup = await client.query(
      'SELECT id, batch_code, food_safety_passed FROM pickup_batches WHERE idempotency_key = $1 AND receiver_id = $2',
      [input.idempotencyKey, input.receiver.id]
    );
    if (dup.rowCount && dup.rowCount > 0) {
      await client.query('ROLLBACK');
      return {
        batchId: dup.rows[0].id,
        batchCode: dup.rows[0].batch_code,
        addedPieces: 0,
        rejected: !dup.rows[0].food_safety_passed,
      };
    }

    const batchCode = `PK-${randomUUID()}`;
    const batchRes = await client.query(
      `INSERT INTO pickup_batches (
         batch_code, branch_id, receiver_id, no_goods_flag,
         check_packaging, check_expiry, check_storage, photo_url, note, idempotency_key, quality_acknowledged
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, batch_code, food_safety_passed`,
      [
        batchCode,
        input.branchId,
        input.receiver.id,
        input.noGoodsFlag,
        input.checkPackaging,
        input.checkExpiry,
        input.checkStorage,
        input.photoUrl ?? null,
        input.note ?? null,
        input.idempotencyKey,
        input.noGoodsFlag?null:input.qualityAcknowledged??false,
      ]
    );
    const batchId = batchRes.rows[0].id;
    await reconcileDeclaration(client, input, batchId, allSafetyPassed);
    let addedPieces = 0;

    if (!input.noGoodsFlag) {
      for (const item of input.items) {
        const prodRes = await client.query(
          'SELECT id, category_id, default_weight_grams FROM products WHERE id = $1',
          [item.productId]
        );
        if (prodRes.rowCount === 0) throw new Error('ไม่พบสินค้าในฐานข้อมูล');
        const prod = prodRes.rows[0];
        const unitWeight = item.weightOverrideGrams ?? prod.default_weight_grams;

        await client.query(
          `INSERT INTO pickup_items (
             pickup_batch_id, product_id, category_id, quantity_pcs, weight_per_unit_grams, is_rejected, reject_reason
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            batchId,
            prod.id,
            prod.category_id,
            item.quantityPcs,
            unitWeight,
            !allSafetyPassed,
            !allSafetyPassed ? 'ไม่ผ่านเกณฑ์ Food Safety' : null,
          ]
        );

        if (allSafetyPassed) {
          addedPieces += item.quantityPcs;
          await client.query(
            `INSERT INTO user_stock_items (
               holder_user_id, origin_receiver_id, pickup_batch_id, branch_id,
               product_id, category_id, quantity_pcs, weight_per_unit_grams, expiry_date, status
             ) VALUES ($1, $1, $2, $3, $4, $5, $6, $7, $8, 'IN_STOCK')`,
            [input.receiver.id, batchId, input.branchId, prod.id, prod.category_id, item.quantityPcs, unitWeight, item.expiryDate??null]
          );
        }
      }
    }

    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data)
       VALUES ($1, 'CREATE_PICKUP', 'pickup_batches', $2, $3)`,
      [input.receiver.id, batchId, JSON.stringify({ batchCode, addedPieces, rejected: !allSafetyPassed })]
    );

    await client.query('COMMIT');
    return { batchId, batchCode, addedPieces, rejected: !allSafetyPassed };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function transferUserStock(input: {
  fromUser: UserProfile;
  toUserId: string;
  idempotencyKey: string;
  note?: string;
  items: Array<{ stockItemId: string; quantityPcs: number }>;
}): Promise<{ transferId: string; totalPieces: number; totalWeightGrams: number }> {
  if (input.fromUser.id === input.toUserId) {
    throw new Error('ไม่สามารถโอนสินค้าให้ตนเองได้');
  }

  if (!isDatabaseConfigured()) {
    const db = getDemoDb();
    const cached = db.idempotencyKeys.get(`transfer:${input.idempotencyKey}`) as
      | { transferId: string; totalPieces: number; totalWeightGrams: number }
      | undefined;
    if (cached) return cached;

    const targetUser = db.users.find((u) => u.id === input.toUserId);
    if (!targetUser) throw new Error('ไม่พบผู้รับโอนปลายทาง');

    let totalPieces = 0;
    let totalWeightGrams = 0;

    // Validate all first for atomic behavior
    for (const reqItem of input.items) {
      const src = db.stocks.find(
        (s) => s.id === reqItem.stockItemId && s.holderUserId === input.fromUser.id && s.quantityPcs > 0
      );
      if (!src) throw new Error('ไม่พบสินค้าในสต็อกหรือถูกโอนไปแล้ว');
      if (src.quantityPcs < reqItem.quantityPcs) {
        throw new Error(`สินค้า ${src.productName} คงเหลือไม่พอ (เหลือ ${src.quantityPcs} ชิ้น)`);
      }
    }

    for (const reqItem of input.items) {
      const src = db.stocks.find((s) => s.id === reqItem.stockItemId)!;
      src.quantityPcs -= reqItem.quantityPcs;
      src.totalWeightGrams = src.quantityPcs * src.weightPerUnitGrams;

      totalPieces += reqItem.quantityPcs;
      totalWeightGrams += reqItem.quantityPcs * src.weightPerUnitGrams;

      const targetExisting = db.stocks.find(
        (s) =>
          s.holderUserId === input.toUserId &&
          s.productId === src.productId &&
          s.branchId === src.branchId &&
          s.weightPerUnitGrams === src.weightPerUnitGrams
      );
      if (targetExisting) {
        targetExisting.quantityPcs += reqItem.quantityPcs;
        targetExisting.totalWeightGrams = targetExisting.quantityPcs * targetExisting.weightPerUnitGrams;
      } else {
        db.stocks.unshift({
          ...src,
          id: randomUUID(),
          holderUserId: input.toUserId,
          quantityPcs: reqItem.quantityPcs,
          totalWeightGrams: reqItem.quantityPcs * src.weightPerUnitGrams,
          receivedAt: `รับโอน ${formatThaiDate()}`,
        });
      }
    }

    db.stocks = db.stocks.filter((s) => s.quantityPcs > 0);
    const result = { transferId: randomUUID(), totalPieces, totalWeightGrams };
    db.idempotencyKeys.set(`transfer:${input.idempotencyKey}`, result);
    return result;
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [input.idempotencyKey]);
    const dup = await client.query(
      'SELECT id, total_pieces, total_weight_grams FROM stock_transfers WHERE idempotency_key = $1 AND from_user_id = $2',
      [input.idempotencyKey, input.fromUser.id]
    );
    if (dup.rowCount && dup.rowCount > 0) {
      await client.query('ROLLBACK');
      return {
        transferId: dup.rows[0].id,
        totalPieces: dup.rows[0].total_pieces,
        totalWeightGrams: dup.rows[0].total_weight_grams,
      };
    }

    const transferRes = await client.query(
      `INSERT INTO stock_transfers (from_user_id, to_user_id, total_pieces, total_weight_grams, note, idempotency_key)
       VALUES ($1, $2, 1, 1, $3, $4) RETURNING id`,
      [input.fromUser.id, input.toUserId, input.note ?? null, input.idempotencyKey]
    );
    const transferId = transferRes.rows[0].id;
    let totalPieces = 0;
    let totalWeightGrams = 0;

    const sorted = [...input.items].sort((a, b) => a.stockItemId.localeCompare(b.stockItemId));
    for (const item of sorted) {
      const stockRes = await client.query(
        `SELECT *, (expiry_date < CURRENT_DATE) AS expired FROM user_stock_items WHERE id = $1 AND holder_user_id = $2 AND status = 'IN_STOCK' FOR UPDATE`,
        [item.stockItemId, input.fromUser.id]
      );
      if (stockRes.rowCount === 0) throw new Error('ไม่พบสินค้าในสต็อกหรือถูกตัดไปแล้ว');
      const src = stockRes.rows[0];
      if(src.expired) throw new Error('สินค้าหมดอายุ ห้ามโอนหรือส่งมอบ กรุณาติดต่อผู้ดูแล');
      if (src.quantity_pcs < item.quantityPcs) {
        throw new Error(`จำนวนสินค้าคงเหลือไม่พอ (เหลือ ${src.quantity_pcs} ชิ้น)`);
      }

      const remaining = src.quantity_pcs - item.quantityPcs;
      totalPieces += item.quantityPcs;
      totalWeightGrams += item.quantityPcs * src.weight_per_unit_grams;

      await client.query(
        `UPDATE user_stock_items
         SET quantity_pcs = $1,
             status = CASE WHEN $1 = 0 THEN 'TRANSFERRED_OUT'::stock_status ELSE 'IN_STOCK'::stock_status END,
             updated_at = NOW()
         WHERE id = $2`,
        [remaining, src.id]
      );

      const targetRes = await client.query(
        `INSERT INTO user_stock_items (
           holder_user_id, origin_receiver_id, pickup_batch_id, branch_id,
           product_id, category_id, quantity_pcs, weight_per_unit_grams, expiry_date, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'IN_STOCK') RETURNING id`,
        [
          input.toUserId,
          src.origin_receiver_id,
          src.pickup_batch_id,
          src.branch_id,
          src.product_id,
          src.category_id,
          item.quantityPcs,
          src.weight_per_unit_grams,
          src.expiry_date,
        ]
      );

      await client.query(
        `INSERT INTO stock_transfer_items (
           transfer_id, source_stock_item_id, target_stock_item_id, product_id, quantity_pcs, weight_per_unit_grams
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [transferId, src.id, targetRes.rows[0].id, src.product_id, item.quantityPcs, src.weight_per_unit_grams]
      );
    }

    await client.query(
      `UPDATE stock_transfers SET total_pieces = $1, total_weight_grams = $2 WHERE id = $3`,
      [totalPieces, totalWeightGrams, transferId]
    );

    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data)
       VALUES ($1, 'TRANSFER_STOCK', 'stock_transfers', $2, $3)`,
      [input.fromUser.id, transferId, JSON.stringify({ toUserId: input.toUserId, totalPieces, totalWeightGrams })]
    );

    await client.query('COMMIT');
    return { transferId, totalPieces, totalWeightGrams };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deliverUserStock(input: {
  deliverer: UserProfile;
  communityId?: string;
  communityName: string;
  vulnerablePeople: number;
  households: number;
  photoUrl?: string;
  note?: string;
  idempotencyKey: string;
  items: Array<{ stockItemId: string; quantityPcs: number }>;
}): Promise<{ deliveryId: string; deliveryCode: string; totalPieces: number; totalWeightGrams: number }> {
  if (!isDatabaseConfigured()) {
    const db = getDemoDb();
    const cached = db.idempotencyKeys.get(`deliver:${input.idempotencyKey}`) as
      | { deliveryId: string; deliveryCode: string; totalPieces: number; totalWeightGrams: number }
      | undefined;
    if (cached) return cached;

    for (const reqItem of input.items) {
      const src = db.stocks.find(
        (s) => s.id === reqItem.stockItemId && s.holderUserId === input.deliverer.id && s.quantityPcs > 0
      );
      if (!src) throw new Error('ไม่พบสินค้าในสต็อกหรือถูกตัดไปแล้ว');
      if (src.quantityPcs < reqItem.quantityPcs) {
        throw new Error(`สินค้า ${src.productName} คงเหลือไม่พอ (เหลือ ${src.quantityPcs} ชิ้น)`);
      }
    }

    const weights = { dairy: 0, bakery: 0, beverage: 0, meat: 0, produce: 0, other: 0, coffee: 0 };
    let totalPieces = 0;
    let totalWeight = 0;
    let branchName = db.branches[0].displayName;
    let districtId = input.deliverer.districtId ?? 7;
    let receiverLabel = `${input.deliverer.fullName} (${input.deliverer.networkAffiliation})`;

    for (const reqItem of input.items) {
      const src = db.stocks.find((s) => s.id === reqItem.stockItemId)!;
      const w = reqItem.quantityPcs * src.weightPerUnitGrams;
      totalPieces += reqItem.quantityPcs;
      totalWeight += w;
      weights[src.categoryCode] += w;
      branchName = src.branchName;
      receiverLabel = src.originReceiverName;

      const branch = db.branches.find((b) => b.id === src.branchId);
      if (branch) districtId = branch.districtId;

      src.quantityPcs -= reqItem.quantityPcs;
      src.totalWeightGrams = src.quantityPcs * src.weightPerUnitGrams;
    }

    db.stocks = db.stocks.filter((s) => s.quantityPcs > 0);
    const deliveryId = randomUUID();
    const deliveryCode = `TX-2569-${String(db.reports.length + 1).padStart(3, '0')}`;

    const districtBranch = db.branches.find((b) => b.districtId === districtId);
    db.reports.unshift({
      id: deliveryId,
      deliveryCode,
      date: formatThaiDate(),
      districtId,
      districtName: districtBranch?.districtName ?? 'อ.ดอนพุด',
      branch: branchName,
      weights,
      totalPieces,
      receiver: receiverLabel,
      deliverer: `${input.deliverer.fullName} (${input.deliverer.networkAffiliation})`,
      totalWeight,
      totalWeightKg: Number((totalWeight / 1000).toFixed(2)),
      co2SavedKg: calculateCO2SavedKg(totalWeight),
      vulnerablePeople: input.vulnerablePeople,
      households: input.households,
      community: input.communityName,
      note: input.note || 'ส่งมอบเรียบร้อย ผ่านเกณฑ์ Food Safety',
    });

    const result = { deliveryId, deliveryCode, totalPieces, totalWeightGrams: totalWeight };
    db.idempotencyKeys.set(`deliver:${input.idempotencyKey}`, result);
    return result;
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [input.idempotencyKey]);
    const dup = await client.query(
      'SELECT id, delivery_code FROM deliveries WHERE idempotency_key = $1 AND deliverer_id = $2',
      [input.idempotencyKey, input.deliverer.id]
    );
    if (dup.rowCount && dup.rowCount > 0) {
      await client.query('ROLLBACK');
      return { deliveryId: dup.rows[0].id, deliveryCode: dup.rows[0].delivery_code, totalPieces: 0, totalWeightGrams: 0 };
    }

    const deliveryCode = `TX-${randomUUID()}`;
    const area = await client.query(`SELECT s.district_id, c.full_label FROM communities c JOIN subdistricts s ON s.id=c.subdistrict_id WHERE c.id=$1 AND c.is_active=TRUE`, [input.communityId]);
    if (!area.rows[0]) throw new Error('กรุณาเลือกหมู่บ้านจากทะเบียนพื้นที่');
    if (input.deliverer.role !== 'PROVINCE_ADMIN' && input.deliverer.districtId !== area.rows[0].district_id) throw new Error('ไม่มีสิทธิ์ส่งมอบนอกพื้นที่รับผิดชอบ');
    const districtId = area.rows[0].district_id;

    const delRes = await client.query(
      `INSERT INTO deliveries (
         delivery_code, deliverer_id, district_id, community_id, community_name_snapshot,
         vulnerable_people_count, households_count, photo_url, note, idempotency_key
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        deliveryCode,
        input.deliverer.id,
        districtId,
        input.communityId ?? null,
        area.rows[0].full_label,
        input.vulnerablePeople,
        input.households,
        input.photoUrl ?? null,
        input.note ?? 'ส่งมอบเรียบร้อย ผ่านเกณฑ์ Food Safety',
        input.idempotencyKey,
      ]
    );
    const deliveryId = delRes.rows[0].id;
    let totalPieces = 0;
    let totalWeightGrams = 0;

    const sorted = [...input.items].sort((a, b) => a.stockItemId.localeCompare(b.stockItemId));
    for (const item of sorted) {
      const stockRes = await client.query(
        `SELECT *, (expiry_date < CURRENT_DATE) AS expired FROM user_stock_items WHERE id = $1 AND holder_user_id = $2 AND status = 'IN_STOCK' FOR UPDATE`,
        [item.stockItemId, input.deliverer.id]
      );
      if (stockRes.rowCount === 0) throw new Error('ไม่พบสินค้าในสต็อกหรือถูกตัดไปแล้ว');
      const src = stockRes.rows[0];
      if(src.expired) throw new Error('สินค้าหมดอายุ ห้ามโอนหรือส่งมอบ กรุณาติดต่อผู้ดูแล');
      if (src.quantity_pcs < item.quantityPcs) {
        throw new Error(`จำนวนสินค้าคงเหลือไม่พอ (เหลือ ${src.quantity_pcs} ชิ้น)`);
      }

      const remaining = src.quantity_pcs - item.quantityPcs;
      totalPieces += item.quantityPcs;
      totalWeightGrams += item.quantityPcs * src.weight_per_unit_grams;

      await client.query(
        `UPDATE user_stock_items
         SET quantity_pcs = $1,
             status = CASE WHEN $1 = 0 THEN 'DELIVERED'::stock_status ELSE 'IN_STOCK'::stock_status END,
             updated_at = NOW()
         WHERE id = $2`,
        [remaining, src.id]
      );

      await client.query(
        `INSERT INTO delivery_items (
           delivery_id, stock_item_id, branch_id, origin_receiver_id,
           product_id, category_id, quantity_pcs, weight_per_unit_grams
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          deliveryId,
          src.id,
          src.branch_id,
          src.origin_receiver_id,
          src.product_id,
          src.category_id,
          item.quantityPcs,
          src.weight_per_unit_grams,
        ]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data)
       VALUES ($1, 'DELIVER_CHECKOUT', 'deliveries', $2, $3)`,
      [input.deliverer.id, deliveryId, JSON.stringify({ deliveryCode, totalPieces, totalWeightGrams })]
    );

    await client.query('COMMIT');
    return { deliveryId, deliveryCode, totalPieces, totalWeightGrams };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listProvincialReport(user: UserProfile): Promise<DeliveryReportRow[]> {
  if (!isDatabaseConfigured()) {
    const reports = getDemoDb().reports;
    if (user.role === 'PROVINCE_ADMIN') return reports;
    if (user.role === 'DISTRICT_ADMIN' && user.districtId) {
      return reports.filter((r) => r.districtId === user.districtId);
    }
    return reports;
  }

  const pool = getPool();
  const whereClause =
    user.role === 'PROVINCE_ADMIN' ? '' : user.role === 'DISTRICT_ADMIN' && user.districtId ? 'WHERE district_id = $1' : 'WHERE delivery_id IN (SELECT id FROM deliveries WHERE deliverer_id = $1 UNION SELECT delivery_id FROM delivery_items WHERE origin_receiver_id = $1)';
  const params: (string | number)[] = user.role === 'PROVINCE_ADMIN' ? [] : user.role === 'DISTRICT_ADMIN' && user.districtId ? [user.districtId] : [user.id];

  const { rows } = await pool.query(
    `SELECT * FROM v_provincial_delivery_report ${whereClause} ORDER BY delivered_at DESC`,
    params
  );

  return rows.map((r) => ({
    id: r.delivery_id,
    deliveryCode: r.delivery_code,
    date: new Date(r.delivery_date).toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    districtId: r.district_id,
    districtName: r.district_name,
    branch: `${r.branch_name} (รหัส ${r.branch_code})`,
    weights: {
      dairy: r.dairy_grams,
      bakery: r.bakery_grams,
      beverage: r.beverage_grams,
      meat: r.meat_grams,
      produce: r.produce_grams,
      other: r.other_grams,
      coffee: r.coffee_grams,
    },
    totalPieces: r.total_pieces,
    receiver: r.receiver_names,
    deliverer: r.deliverer_name,
    totalWeight: r.total_weight_grams,
    totalWeightKg: Number(r.total_weight_kg),
    co2SavedKg: Number(r.co2_saved_kg),
    vulnerablePeople: r.vulnerable_people_count,
    households: r.households_count,
    community: r.community_name,
    note: r.note,
  }));
}

export function getCategoryLabel(id: number): string {
  return getCategoryById(id).short;
}
