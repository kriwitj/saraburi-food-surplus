# Desktop Back-Office & Operations Console

ส่วนต่อขยายของ Saraburi Food Surplus ใช้ Login, PostgreSQL และ API รับ–โอน–ส่งมอบชุดเดียวกับมือถือ หน้าจอจอใหญ่ใช้ Sidebar และตารางเต็มพื้นที่ ส่วนมือถือคง URL และขั้นตอนเดิม

## Login และขอบเขตสิทธิ์

Login ส่งสัญญาณ `desktop` จาก viewport 1024px ขึ้นไป สัญญาณนี้กำหนดเพียงหน้าแรก ไม่ได้ให้สิทธิ์เพิ่ม เซิร์ฟเวอร์ตรวจ session, บทบาท และอำเภอซ้ำในทุก API

| บทบาทในฐานข้อมูล | ชื่อที่รองรับเพิ่มเติม | หน้าแรกบน Desktop | ขอบเขต |
| --- | --- | --- | --- |
| RECEIVER | — | `/operations/stock` | สต็อกตนเอง รับเข้า โอน และประวัติที่เกี่ยวข้อง |
| SENDER | — | `/operations/stock` | สต็อกตนเอง ส่งมอบ และประวัติที่เกี่ยวข้อง |
| BOTH | — | `/operations/stock` | รับ–โอน–ส่งมอบของตนเอง |
| DISTRICT_ADMIN | AMPHOE_ADMIN | `/admin/dashboard` | Dashboard รายการ รูปหลักฐาน การแก้ไข และรายงานเฉพาะอำเภอตนเอง |
| PROVINCE_ADMIN | PROVINCIAL_ADMIN | `/admin/dashboard` | ทุกอำเภอ และแก้ Master Data กลาง/บัญชีผู้ใช้ได้ |

ชื่อบทบาทเดิมถูกเก็บไว้เพื่อให้บัญชีและ API เดิมยังทำงาน API จัดการผู้ใช้รับชื่อเรียกใหม่แล้วแปลงเป็น enum เดิม ไม่เพิ่ม enum ที่มีความหมายซ้ำ

ผู้ดูแลอำเภอไม่สามารถเปลี่ยน query เพื่อดูอำเภออื่นได้ ผู้ดูแลจังหวัดจัดการบทบาทและเปิด–ปิดบัญชีได้ การแก้บัญชีเพิกถอน session เดิม และไม่อนุญาตให้ปิด/ลดสิทธิ์ตนเองหรือเอาผู้ดูแลจังหวัดที่เข้าสู่ระบบได้คนสุดท้ายออก

## โครงหน้าจอและ Route Groups

```text
src/app/
  layout.tsx                    ฟอนต์และโครง HTML ร่วม
  login/                        Unified Login
  (field)/                      MobileShell และ AppProvider
    field/page.tsx              /field
    field/receive/ transfer/ deliver/ reports/
  (desktop)/                    ConsoleShell + Sidebar + ConsoleProvider + AppProvider
    operations/
      stock/                    สต็อกตนเองและเลือกจำนวน
      receive/                  ตารางรับอาหารหลายรายการ
      transfer/                 เลือกผู้รับโอน
      deliver/                  ส่งมอบพร้อมพื้นที่และรูป
      history/                  ประวัติของตนเอง
    (admin)/admin/              ตรวจสิทธิ์แอดมินซ้ำ
      dashboard/
      transactions/
      products/
      users/
      locations/
      reports/
  api/                          session และ PostgreSQL ร่วมกัน
```

```mermaid
flowchart TD
  Login[Unified Login] --> Session[ตรวจ session และบทบาท]
  Session --> Field[มือถือ: MobileShell]
  Session --> Ops[Desktop: Stock / Receive / Transfer / Deliver / History]
  Session --> Admin[Desktop: Dashboard / Transactions / Reports]
  Admin --> Scope[บังคับอำเภอจากบัญชีฝั่งเซิร์ฟเวอร์]
  Admin --> Province[เฉพาะจังหวัด: Products / Users / Locations]
  Field --> API[Shared API + PostgreSQL]
  Ops --> API
  Scope --> API
  Province --> API
```

Wireframe หลัก:

```text
┌──────────────────────┬────────────────────────────────────────────────────┐
│ Saraburi Food Surplus│ Breadcrumb                  ชื่อ / บทบาท / Logout │
│                      ├────────────────────────────────────────────────────┤
│ Dashboard            │ ปี พ.ศ.  / เดือน / อำเภอ                         │
│ ตรวจรายการและหลักฐาน ├────────────────────────────────────────────────────┤
│ สต็อกของฉัน          │ KPI / แผงค้นหา / ตาราง / ฟอร์ม                    │
│ รับอาหารแบบตาราง     │                                                    │
│ โอน / ส่งมอบ         │                                    Evidence Drawer │
│ ประวัติของฉัน        │                                    รูปรับ | รูปส่ง │
│ สินค้า / ผู้ใช้       │                                    ข้อมูล + Audit │
│ สาขาและพื้นที่       │                                                    │
│ รายงาน Excel         │                                                    │
└──────────────────────┴────────────────────────────────────────────────────┘
```

## 7 โมดูล

### 1. Dashboard

`Dashboard` → KPI 6 ใบ → กราฟแท่งแนวนอน 7 หมวด → อันดับอำเภอและสาขา → Stock Aging

- น้ำหนักและชิ้นคำนวณจาก `delivery_items` ตามช่วงวันที่ส่งมอบ
- คน/ครัวเรือนรวมจาก `deliveries` ที่ไม่ซ้ำ ไม่รวมซ้ำจากการ join สาขาหรือสินค้า
- อัตราสำเร็จติดตามล็อตที่รับเข้าและผ่านเกณฑ์ในช่วงที่เลือก: ชิ้นจากล็อตเหล่านั้นที่ส่งมอบถึงวันสิ้นสุด ÷ ชิ้นที่รับเข้า
- Stock Aging เป็นสต็อกปัจจุบันทุกวันรับเข้า แยกหมดอายุ ใกล้หมดอายุภายใน 1 วัน ค้างเกิน 24 ชั่วโมง และไม่ระบุวันหมดอายุ
- **ข้อสมมติฐาน:** 24 ชั่วโมงและ 1 วันเป็นค่าเตือนเริ่มต้น ยังไม่ใช่มาตรฐาน Food Safety ของทุกชนิดอาหาร
- **ข้อสมมติฐาน:** CO₂ ใช้ 1.9 kgCO₂e/กก. ตามต้นแบบ ต้องยืนยันตัวคูณก่อนรายงานทางการ
- จำนวนสาขาแสดงทะเบียนที่เปิดใช้งานจริง ไม่ใส่ 104 เป็นยอดผลการดำเนินงานเมื่อยังไม่ได้ยืนยันรายชื่อ

### 2. Desktop Operations

`BatchReceive` = เลือกสาขา + ตรวจคุณภาพ → ช่องยิงบาร์โค้ด/ค้นหาชื่อ → ตารางจำนวน น้ำหนัก วันหมดอายุ → สรุปด้านขวาและรูปหลักฐาน

`StockOperations` = ตารางคลังตนเอง → checkbox และจำนวนที่เลือก → เลือกผู้รับโอน หรือพื้นที่/คน/ครัวเรือน/รูปส่งมอบ → ยืนยัน

ใช้ `/api/pickups`, `/api/stock/transfer`, `/api/deliveries` เดิม มี idempotency, transaction และ stock row locks สินค้าหมดอายุไม่อนุญาตให้โอนหรือส่งมอบ ตรวจวันตาม Asia/Bangkok คิวรอส่งผูกกับผู้ใช้เดิม

### 3. Transactions & Evidence

`Transactions` มี search, วันที่เริ่ม–สิ้นสุด, ประเภท, สถานะ, อำเภอ, สาขา, ผู้ทำรายการ และผู้รับโอน พร้อม pagination ฝั่งเซิร์ฟเวอร์

`EvidenceDrawer` แสดงรูปรับและรูปส่งมอบคู่กัน รายการสินค้า หมวดหมู่ พื้นที่ จำนวนคน/ครัวเรือน และพิกัดที่มีจริงในทะเบียน หากไม่มีพิกัดจะแสดงว่าไม่ระบุ ไม่สร้างค่าประมาณขึ้นเอง

การแก้ไขบังคับเหตุผลอย่างน้อย 8 ตัวอักษร ใช้ `expectedRevision` ป้องกันเขียนทับการแก้ไขของคนอื่น:

| รายการ | กฎแก้ไข |
| --- | --- |
| รับเข้า | แก้จำนวน/น้ำหนักได้ก่อนมีการเคลื่อนไหวต่อ ปรับ pickup item และสต็อกคู่กัน |
| รับไม่ผ่านเกณฑ์ | แก้จำนวน/น้ำหนักหลักฐานได้ ไม่มีสต็อกที่แจกจ่ายได้ |
| โอน | แก้จำนวนได้ก่อนสต็อกปลายทางถูกใช้ ปรับต้นทาง/ปลายทางและยอดรวมพร้อมกัน น้ำหนักต้องคงเดิม |
| ส่งมอบ | แก้จำนวนตามสต็อกที่เหลือ ลดจำนวนแล้วคืนสต็อกให้ผู้ถือครองเดิม แก้น้ำหนัก snapshot ของการส่งมอบ พื้นที่ คน และครัวเรือนได้ |

ถ้ารายการต้นทางถูกใช้งานต่อแล้ว ระบบปฏิเสธการแก้ที่อาจทำให้สต็อกเสียสมดุล ให้แก้รายการปลายทางที่เกี่ยวข้องแทน ไม่แก้ยอดย้อนหลังโดยไม่มีผลต่อ ledger

### 4. Product Master

ค้นหา กรองสินค้ารอตรวจสอบ แก้ชื่อ หมวด น้ำหนักมาตรฐาน และอนุมัติได้เฉพาะผู้ดูแลจังหวัด การเปลี่ยนน้ำหนักมาตรฐานไม่เขียนทับน้ำหนักในประวัติ

รวมสินค้าโดยเก็บรายการเดิมเป็น alias ผ่าน `merged_into_id` บาร์โค้ดเดิมยังสแกนเข้ารายการหลักได้ สต็อกที่ถืออยู่เปลี่ยนการอ้างอิงสินค้า แต่เก็บน้ำหนัก/หมวดใน snapshot เดิม ประวัติไม่ถูกลบ

CSV/XLSX ใช้หัวคอลัมน์:

```text
barcode,product_name,category_id,default_weight_grams,is_verified
```

ดาวน์โหลด Export เพื่อใช้เป็นแม่แบบ Import ตรวจทั้งไฟล์ก่อนบันทึก และ rollback ทั้งชุดหากแถวใดไม่ผ่าน รองรับ 5,000 รายการ/2 MB บาร์โค้ดให้เก็บเป็นข้อความเพื่อรักษาเลขศูนย์นำหน้า

### 5. User & RBAC Master

สร้าง/แก้ชื่อ รหัส Login เครือข่าย บทบาท อำเภอ ตำบล และเปิด–ปิดบัญชีบนเว็บ รหัสผ่านใหม่ต้องมีอย่างน้อย 12 ตัวอักษร เก็บ scrypt hash เท่านั้น ไม่ส่ง hash/password กลับผ่าน API หรือ Audit Log

รองรับเครือข่ายกำนันเพิ่มเติมจาก พชอ./พชต./อพม./ผญบ./อสม./รพ.สต. และเครือข่ายเดิม

### 6. Branch & Location Master

สลับทะเบียนสาขา ตำบล และหมู่บ้าน/ชุมชน ค้นหาและแก้ไขได้ตามสิทธิ์จังหวัด ผูกตำบลกับอำเภอและชุมชนกับตำบลที่มีอยู่จริง เปิด–ปิดรายการแทนการลบประวัติ พิกัดที่มีในข้อมูลกรมการปกครองถูกเก็บพร้อมทะเบียน และไม่เขียนทับพิกัดที่เจ้าหน้าที่แก้ไว้ สามารถเติมเฉพาะพิกัดที่ยังว่างด้วย `npm run data:import -- --coordinates-only`

ชุด Master Data ใช้เฉพาะสาขาในจังหวัดสระบุรีที่สถานะเป็น **เปิดใช้งาน** ตามไฟล์ต้นทาง รวม 108 สาขาครบ 13 อำเภอ หน้าจอแสดงยอดสาขาที่เปิดใช้งานจริงตามตัวกรอง ผู้ดูแลเปลี่ยนสถานะสาขาในทะเบียนได้

### 7. Reports & Official Excel

ตารางแสดงวันที่ สาขา น้ำหนัก 7 หมวด (กรัม) จำนวนชิ้น ผู้รับ ผู้ส่ง น้ำหนักกก./กรัม คน ครัวเรือน ชุมชน และหมายเหตุ อ้างอิงคอลัมน์จากไฟล์ดอนพุดและหนองแซงที่มีอยู่ในโฟลเดอร์โครงการ

Export `.xlsx` แยกชีตตามเดือนหรืออำเภอ มีหัวตารางสองระดับ freeze panes ตัวกรอง รูปแบบตัวเลข และแถวรวม ไม่ใช่ CSV ที่เปลี่ยนนามสกุล

กรณีหนึ่งการส่งมอบมีหลายสาขา แสดงยอดอาหารทุกสาขา แต่คน/ครัวเรือนเฉพาะแถวแรกของการส่งมอบที่อยู่ในตัวกรอง ทำให้รวมแล้วไม่ซ้ำ จำนวนคนเป็น **คน-ครั้ง** ไม่ใช่บุคคลไม่ซ้ำข้ามวัน

## SQL และ Audit Log

Migration อยู่ที่ `db/migrations/002-desktop-console.sql` และ `003-transfer-area.sql` มี view รวม 3 ประเภทธุรกรรม `v_console_transactions`, `revision` และ trigger ป้องกัน UPDATE/DELETE ใน `audit_logs`

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  before_data JSONB,
  after_data JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- ตารางที่มีอยู่ใช้ ALTER TABLE ผ่าน migration ไม่ต้องสร้างซ้ำ
```

```sql
INSERT INTO audit_logs
  (actor_id, action, entity_type, entity_id, before_data, after_data, reason)
VALUES ($1, 'ADMIN_DELIVERIES', 'deliveries', $2, $3::jsonb, $4::jsonb, $5);
```

การปรับยอดและการเขียน Audit Log อยู่ใน transaction เดียวกัน ใช้ `SELECT ... FOR UPDATE` ก่อนแก้ และ `revision` ตรวจ stale edits

```sql
SELECT * FROM deliveries WHERE id = $1 FOR UPDATE;
-- ตรวจพื้นที่และ expectedRevision ก่อนปรับ stock / delivery_items
UPDATE deliveries SET revision = revision + 1 WHERE id = $1;
-- INSERT audit_logs ก่อน COMMIT
```

## Route Handler Export ที่ใช้จริง

ดู `src/app/api/admin/reports/export/route.ts` และ `src/lib/console-excel.ts`:

```ts
const user = await getActiveUser();
requireAdmin(user);
const filters = consoleFilters(new URL(req.url).searchParams, user);
const rows = await reportRows(filters, user);
const buffer = await officialWorkbook(rows, 'district', `${filters.start} ถึง ${filters.end}`);
return new Response(new Uint8Array(buffer), {
  headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="Saraburi_Food_Surplus.xlsx"',
    'Cache-Control': 'private, no-store'
  }
});
```

## เปิดใช้งานและทดสอบ

```bash
npm ci
npm run db:migrate
npm run build
npm run test:console
```

Docker local ใช้ `docker compose restart web` เพื่อติดตั้งแพ็กเกจและรัน migration ใหม่ ส่วน production ต้อง rebuild image ด้วยคำสั่ง Compose production เดิมก่อนเปิดใช้รุ่นนี้ บัญชีเดิมและประวัติธุรกรรมคงอยู่

หน้าหลัก Desktop: `/admin/dashboard` สำหรับแอดมิน และ `/operations/stock` สำหรับเจ้าหน้าที่ การตรวจอัตโนมัติสร้างฐานข้อมูลชั่วคราว `sfs_console_test_*` ครอบคลุมสิทธิ์ข้ามพื้นที่ รูปหลักฐาน การปรับสต็อก/Revision/Audit, สินค้าและผู้ใช้, KPI ไม่ซ้ำ และไฟล์ XLSX ที่เปิดอ่านกลับได้

หน้าแรก `/` เป็น Landing Page สาธารณะ เข้าใช้งานผ่าน `/workspace` ซึ่งเลือกหน้าตามอุปกรณ์และบทบาท หรือเปิด `/field` สำหรับหน้ามือถือโดยตรง ลิงก์มือถือเดิมมี redirect ไป `/field/...`
