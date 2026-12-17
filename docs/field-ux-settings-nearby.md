# Field UX, Settings และสาขาใกล้ฉัน

## โครงหน้าจอและ Navigation

| ส่วน | การจัดวางและพฤติกรรม |
| --- | --- |
| Header | โลโก้ ชื่อระบบ และจำนวนสาขาในสิทธิ์ ไม่มีปุ่มบัญชี/ออกจากระบบ/ติดตั้งแอป |
| `/field` | บัตรสรุปชิ้น กก. และกรัม → รายการคงเหลือพร้อมทางลัดโอนหรือส่งมอบ |
| สต็อกว่าง | มีคำแนะนำและลิงก์รับของขนาดเล็กในพื้นที่รายการคงเหลือ |
| Bottom nav | สต็อกของฉัน / สแกนรับเข้า / ส่งมอบ–โอน / ประวัติ / ตั้งค่า รวม 5 แท็บ ซ่อนระหว่างรับ โอน และส่งมอบ |
| `/field/settings` | ชื่อ รหัส บทบาท เครือข่าย พื้นที่รับผิดชอบ → ลิงก์ `/install` → สถานะเครือข่าย/ค้างส่ง → ออกจากระบบ |
| `/field/receive` | ปุ่มใกล้ฉัน + ค้นหาชื่อ/รหัส + ตัวกรองอำเภอ + ตัวเลือกสาขา + รายละเอียดสาขาที่เลือกและลิงก์แผนที่ |

พื้นที่กลางเลื่อนได้ ส่วนหัวและเมนูล่างอยู่ใน Visual Viewport เดิม รองรับ safe-area ของ iOS ไม่บังคับปิด pinch zoom บัญชีและการเรียก API ยังคงตรวจ session/role/พื้นที่เดิม การออกจากระบบทำผ่าน POST และแจ้งข้อผิดพลาดในหน้าตั้งค่า คิวค้างส่งยังผูกกับบัญชีเดิมบนอุปกรณ์ ไม่ล้างโดยอัตโนมัติ

## SQL Migration และระยะทาง

ไฟล์จริง: `db/migrations/004-branch-locations.sql` ทำงานผ่าน `npm run db:migrate` และ startup ของ Docker Compose

```sql
ALTER TABLE branches
  ADD COLUMN latitude DOUBLE PRECISION,
  ADD COLUMN longitude DOUBLE PRECISION,
  ADD COLUMN google_maps_url VARCHAR(2048),
  ADD CONSTRAINT branches_latitude_range CHECK (latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT branches_longitude_range CHECK (longitude BETWEEN -180 AND 180),
  ADD CONSTRAINT branches_coordinates_pair
    CHECK ((latitude IS NULL) = (longitude IS NULL));

CREATE INDEX idx_branches_active_coordinates
  ON branches (district_id, latitude, longitude)
  WHERE is_active AND latitude IS NOT NULL AND longitude IS NOT NULL;
```

Migration จริงเพิ่ม HTTPS constraint และ SQL function `branch_distance_km` ด้วย ไม่ต้องติดตั้ง PostGIS พิกัดที่ยังไม่รู้เป็น NULL ทั้งคู่ ไม่ใช้ 0 หรือจุดกลางอำเภอแทน Index นี้ช่วยกรองพื้นที่/กรอบพิกัด ไม่ได้ทำให้การเรียงตาม Haversine ใช้ index โดยตรง สำหรับทะเบียนระดับร้อยสาขาคำนวณทั้งหมดในขอบเขตสิทธิ์ได้

ตัวอย่าง SQL สำหรับ API ฝั่ง server หากต้องการย้ายการเรียงจาก client ในอนาคต:

```sql
-- $1 latitude, $2 longitude: validate ranges before querying; allow NULL without GPS.
-- $3 district_id MUST come from the authenticated user; NULL only for province admin.
SELECT b.id, b.branch_code, b.branch_name, b.latitude, b.longitude,
       b.google_maps_url,
       branch_distance_km($1::float8, $2::float8, b.latitude, b.longitude) AS distance_km
FROM branches b
WHERE b.is_active AND ($3::int IS NULL OR b.district_id = $3)
ORDER BY distance_km ASC NULLS LAST, b.branch_code ASC;
```

ทั้ง SQL function และ client ใช้ Haversine โดยรัศมีโลกเฉลี่ย 6371.0088 กม.:

```ts
const radians = (degrees: number) => degrees * Math.PI / 180;
const a = Math.sin(radians(lat2 - lat1) / 2) ** 2
  + Math.cos(radians(lat1)) * Math.cos(radians(lat2))
  * Math.sin(radians(lon2 - lon1) / 2) ** 2;
const km = 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
```

เป็นระยะเส้นตรงโดยประมาณ ไม่ใช่ระยะทางตามถนน ตัวเลขอาจเปลี่ยนตามความคลาดเคลื่อน GPS

## Flow ใกล้ฉันและ Fallback

1. โหลดเฉพาะสาขาเปิดใช้งานในสิทธิ์ผ่าน `/api/bootstrap` เริ่มจากตัวกรอง **แจ้งสินค้าแล้ว** แสดง 6 สาขาแรก และเพิ่มได้ครั้งละสูงสุด 10 สาขา ตัวเลขหลังชื่อแต่ละตัวกรองนับจากทุกสาขาที่ตรงคำค้นและอำเภอ
2. หากเบราว์เซอร์เคยอนุญาตตำแหน่งแล้ว ระบบใช้สิทธิ์เดิมเพื่อเรียงลำดับ เมื่อยังไม่มีสิทธิ์ ผู้ใช้กด **สาขาใกล้ฉัน** เพื่อขออนุญาต พิกัดผู้ใช้อยู่ในหน่วยความจำของหน้า
3. ค้นจากชื่อ รหัสสาขา อำเภอ และสถานะจากข้อมูลทั้งหมดในสิทธิ์ แล้วเรียงใกล้ไปไกลเมื่อมีพิกัด สาขาไม่มีพิกัดอยู่ท้าย เปลี่ยนตัวกรองแล้วกลับไปแสดง 6 สาขาแรก
4. แตะทั้งแถวเพื่อเลือกหรือแตะซ้ำเพื่อยกเลิก ป้ายสถานะแสดงว่ามีใบแจ้งรอรับหรือยัง เมื่ออัปเดต GPS หรือโหลดสถานะสาขาล่าสุด ระบบคงสาขาที่เลือกไว้ ตราบใดที่สาขานั้นยังอยู่ในสิทธิ์
5. ไม่มี HTTPS, ไม่รองรับ, ปฏิเสธสิทธิ์, GPS ใช้ไม่ได้ หรือ timeout: แสดงข้อความและให้ค้นหา/กรองอำเภอ/เลือกเองต่อได้
6. ไม่มีพิกัด: ไม่แสดงระยะ; ถ้ามีลิงก์ Google Maps ที่รับรองเปิดลิงก์นั้นได้ ถ้ามีเฉพาะพิกัดสร้างลิงก์ Maps จากพิกัด ไม่ค้นหาพิกัดด้วยชื่อเอง
7. ลิงก์แผนที่เปิดแท็บใหม่ `rel="noopener noreferrer"`; รับเฉพาะลิงก์ Google Maps HTTPS ไม่รับ JavaScript URL หรือโดเมนอื่น

ตัวอย่าง TypeScript ที่ใช้ใน `src/components/BranchSelector.tsx`:

```ts
navigator.geolocation.getCurrentPosition(
  result => setPosition({
    latitude: result.coords.latitude,
    longitude: result.coords.longitude,
    accuracy: result.coords.accuracy,
  }),
  error => showManualSelectionMessage(error.code),
  { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
);
```

โค้ดจริงตรวจ secure context และรองรับการออกจากหน้าระหว่างรอด้วย request token ข้อจำกัดการใช้ HTTPS/ขอสิทธิ์ดู [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition) ลิงก์จากพิกัดใช้ `https://www.google.com/maps/search/?api=1&query=lat,lon` ตาม [Google Maps URLs](https://developers.google.com/maps/documentation/urls/guide)

## การกรอกพิกัดสาขาจริง

ผู้ดูแลจังหวัดแก้ไขที่ `/admin/locations` ได้ โดยกรอก latitude/longitude ครบคู่ และ/หรือ URL Google Maps พร้อมเหตุผลการแก้ไข ทุกครั้งลง `audit_logs` ผู้ดูแลอำเภอและเจ้าหน้าที่ไม่มีสิทธิ์แก้ Master Data นี้ การส่ง payload เก่าที่ไม่มีช่องพิกัดจะรักษาค่าเดิมไว้ การล้างพิกัดต้องส่ง NULL ทั้งคู่

ชุด Master Data ล่าสุดมีพิกัดจากไฟล์ต้นทางสำหรับสาขาที่เปิดใช้งาน 108 แห่ง การนำเข้าแบบเต็มใช้พิกัดจากไฟล์เมื่อสาขายังไม่มีพิกัด ส่วนการซิงก์เฉพาะสถานะคงพิกัดที่บันทึกไว้ในฐานข้อมูล

## Checklist การติดตั้งและทดสอบ

- [x] `/field` แสดงยอดและรายการคงเหลือ รายงานแยกหมวดอยู่ในระบบหลังบ้าน
- [x] แท็บตั้งค่าและข้อมูลบัญชี / ย้าย install+logout ออกจาก header
- [x] Migration, range/pair constraints, index และ Haversine SQL function
- [x] ส่งพิกัดจริงผ่าน bootstrap ตามขอบเขตสิทธิ์
- [x] เพิ่มช่องพิกัด/Maps ใน admin และ audit ก่อน–หลัง
- [x] ค้นหา/กรอง/เรียงระยะและ fallback โดยไม่บล็อกการรับอาหาร
- [x] แก้ modal สินค้าใหม่: สร้าง UUID บน HTTP LAN ได้ ปิดเมื่อ API สำเร็จ ไม่รอ bootstrap ใหม่ แสดง error และลองซ้ำได้
- [ ] กรอกและตรวจรับรองพิกัดสาขาจริง
- [ ] ทดสอบ GPS/กล้อง/ติดตั้ง PWA บน iOS/Android จริงผ่าน HTTPS ที่เชื่อถือ

รัน `npm test`, `npm run lint`, `npm run build`, `npm run test:console`, และ `npm run test:landing` (ตั้ง `SFS_PLAYWRIGHT_MODULE` และ `SFS_BROWSER_EXECUTABLE` เพื่อเปิด browser checks) Integration tests ใช้ฐานข้อมูลชั่วคราวแยกต่างหาก
