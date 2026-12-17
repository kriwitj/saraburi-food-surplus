# การแสดงสถานะระหว่างโหลด

| ส่วน | ระหว่างรอ | เมื่อเสร็จ |
| --- | --- | --- |
| เปิดหน้า Field, Store หรือ Desktop | ใช้ `loading.tsx` ระหว่างเปลี่ยนเส้นทาง และ Suspense ระหว่างตรวจสิทธิ์ | คงส่วนหัวและเมนูของ layout ที่ใช้ร่วมกันไว้ |
| Field | โครงบัตรสต็อก สาขา สินค้า และประวัติ ปุ่มค้นหา GPS แสดงสถานะโดยยังค้นหาด้วยชื่อได้ | ใช้ข้อมูลจริง แสดงสถานะว่างเมื่อได้ผลลัพธ์ว่าง หากโหลดไม่ได้ให้ลองใหม่ |
| รับเข้า | โหลดรายการที่ร้านแจ้งพร้อมข้อมูลสาขา แสดงสถานะขณะเปิดกล้อง อัปโหลดรูป และบันทึก | การดึงรายการเข้าตะกร้าใช้ข้อมูลในเครื่องผ่าน React transition |
| ส่งมอบและโอน | ปุ่มในหน้าต่างยืนยันแสดงข้อความแยกตามปลายทาง ระหว่างส่งจะปิดปุ่มย้อนกลับ | ใช้ผลสำเร็จ ข้อผิดพลาด หรือสถานะรอส่งของระบบเดิม |
| Store Portal | บัตรสรุปและรายการจำลองระหว่างโหลด ปุ่มบันทึกผู้ติดต่อ เบอร์สาขา และแจ้งอาหารใช้สถานะของฟอร์ม | ปลดปุ่มเมื่อจบคำขอหรือเปิดหน้าถัดไป |
| Desktop Console | ใช้โครง KPI และตารางระหว่างโหลด ปุ่มบันทึกในฟอร์มแก้ไขและงานรับ โอน ส่งมอบแสดงสถานะเฉพาะงาน | ตารางใช้ผลของตัวกรองล่าสุด ส่วนคำขอเก่าที่ยกเลิกจะไม่แทนข้อมูลใหม่ |

## วิธีใช้

[ActionButton](../src/components/ActionButton.tsx) ใช้ใน Client Component เลือกใช้ `isLoading` เมื่อมีสถานะร่วมกับฟอร์ม หรือส่ง `action` ที่คืน Promise เพื่อให้ปุ่มติดตามสถานะเอง กำหนด `type="submit"` เมื่อใช้ภายในฟอร์มที่ส่งผ่าน onSubmit ค่าเริ่มต้นเป็น button

```tsx
import { ActionButton } from '@/components/ActionButton';

<ActionButton className="console-primary" type="submit"
  disabled={!valid} isLoading={saving} loadingText="กำลังส่งมอบ…">
  ยืนยันส่งข้อมูล
</ActionButton>

<ActionButton action={refresh} loadingText="กำลังโหลด…" className="console-secondary">
  รีเฟรชข้อมูล
</ActionButton>
```

ระหว่างทำงานปุ่มใช้ `disabled` และ `aria-busy` พร้อมข้อความสถานะ กรณีจัดการสถานะเอง ให้ตรวจ busy ใน handler ก่อนส่ง กำหนดสถานะก่อน await และคืนสถานะใน finally คง idempotency key เดิมเมื่อลองส่งธุรกรรมเดิมซ้ำ

[ListSkeleton](../src/components/ListSkeleton.tsx) ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และไคลเอนต์ ดู [ตัวอย่าง loading.tsx](../src/app/(field)/field/history/loading.tsx) สำหรับการเปลี่ยนเส้นทาง

```tsx
import { ListSkeleton } from '@/components/ListSkeleton';

export default function Loading() {
  return <ListSkeleton variant="history" rows={3} label="กำลังโหลดประวัติ…" />;
}
```

เมื่อโหลดข้อมูลฝั่งไคลเอนต์ ให้ใช้เงื่อนไขของ API แยกจากสถานะเปลี่ยนเส้นทาง เช่น `if (loading) return <ListSkeleton variant="table" />` แยกสถานะ error และข้อมูลว่างให้ชัดเจน

## การเคลื่อนไหวและการทดสอบ

ปุ่มเปลี่ยนความสว่างเมื่อแตะ เมนูหลักใช้ NavigationProgress ภายใน Link ระหว่างรอเส้นทาง ส่วนเนื้อหาและหน้าต่างยืนยันค่อย ๆ ปรากฏใน 160 มิลลิวินาที ไม่มีการหน่วงเพื่อรอให้แอนิเมชันจบ เมื่อเปิด Reduce Motion จะหยุดการหมุน การกะพริบ และการเฟด โดยยังแสดงข้อความสถานะและปิดปุ่มระหว่างรอ

[การทดสอบเบราว์เซอร์](../tests/store.browser.mjs) หน่วง API บันทึกเบอร์ร้านและประวัติชั่วคราวเพื่อตรวจสถานะ disabled, aria-busy และ reduced motion ในชุด `npm run test:integration` เมื่อกำหนด `SFS_PLAYWRIGHT_MODULE` แล้ว
