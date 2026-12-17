# ส่งมอบในหน้าภาคสนาม

[โค้ดหน้าส่งมอบ](../src/components/DeliverTransferView.tsx) ใช้ [FieldFlow](../src/components/FieldFlow.tsx) ร่วมกับหน้ารับเข้า ส่วนหัวและแถบปุ่มอยู่กับที่ เลื่อนเฉพาะเนื้อหา ปุ่มย้อนกลับลดทีละขั้นโดยเก็บข้อมูลไว้ ย้อนจากขั้นแรกกลับหน้าสต็อก

| ขั้น | สถานะและเงื่อนไข |
| --- | --- |
| 1 เลือกจำนวนสินค้า | เก็บ `qty` แยกตามรหัสสต็อก เริ่มที่ 0 แม้เปิดผ่าน `?item=` ซึ่งเลื่อนรายการนั้นขึ้นก่อน รวมจำนวนชิ้นและน้ำหนักจากจำนวนที่เลือกคูณกรัมต่อชิ้น ต้องเลือกอย่างน้อย 1 ชิ้น |
| 2 เลือกส่งมอบให้ใคร | `choice` เลือกกลุ่มเปราะบางหรือโอนต่อ โดยผู้รับอย่างเดียวโอนได้ ผู้ส่งอย่างเดียวส่งมอบได้ บัญชีที่ทำได้ทั้งสองอย่างจะเห็นทั้งสองตัวเลือก เส้นทาง `/field/transfer` เลือกโอนไว้ก่อน ต้องระบุ `targetId` จากรายชื่อที่บัญชีมีสิทธิ์โอนให้ |
| 3 รายละเอียด | ส่งมอบต้องมี `communityId` จำนวนคนและครัวเรือนอย่างละ 1–10,000 และ `photoUrl` หลังอัปโหลดสำเร็จ ส่วนการโอนแสดงชื่อ บทบาท พื้นที่ผู้รับช่วง และรายการสินค้า |

## ตรวจสอบก่อนบันทึก

ปุ่มขั้นสุดท้ายเปิด `SummaryDialog` แสดงชื่อสินค้า สาขา จำนวนต่อรายการ ยอดชิ้นและกรัม รวมทั้งชุมชน จำนวนคนและครัวเรือน หรือชื่อและพื้นที่ของผู้รับโอน ปุ่มกลับไปแก้ไขปิดหน้าต่างและคงขั้นที่ 3 ไว้ หากต้องการเปลี่ยนจำนวนสินค้าให้ย้อนถึงขั้นแรก

รูปหลักฐานอัปโหลดเมื่อเลือกไฟล์ การส่งมอบหรือโอนเริ่มเมื่อกด **ยืนยันส่งข้อมูล** เท่านั้น โดยตรวจข้อมูลซ้ำกับ `review` และกันกดซ้ำด้วย `pending` ส่งรายการที่มากกว่า 0 ผ่าน `submitWithQueue` ไปที่ `/api/deliveries` หรือ `/api/stock/transfer` ใช้ `idempotencyKey` เดิมหากลองซ้ำด้วยข้อมูลเดิมในฟอร์มนี้ เมื่อออฟไลน์ รายการที่เข้าคิวต้องรอเซิร์ฟเวอร์ยืนยัน

[โค้ด PostgreSQL](../src/lib/store.ts) ตรวจคำขอซ้ำใน transaction และล็อกแถวสต็อกด้วย `FOR UPDATE` ก่อนปรับยอด หากสินค้าไม่พอจะยกเลิกทั้งรายการ

## ตัวอย่างจากหน้าส่งมอบ

```tsx
const [qty, setQty] = useState<Record<string, number>>({});
function adjust(id: string, max: number, delta: number) {
  setQty(prev => ({ ...prev, [id]: Math.max(0, Math.min(max, (prev[id] ?? 0) + delta)) }));
}
// ในแถวสินค้า
const n = qty[item.id] ?? 0;
<button disabled={n <= 0} onClick={() => adjust(item.id, item.quantityPcs, -1)}>−</button>
<output>{n}</output>
<button disabled={n >= item.quantityPcs} onClick={() => adjust(item.id, item.quantityPcs, 1)}>+</button>
```

```tsx
const [people, setPeople] = useState('1');
const [households, setHouseholds] = useState('1');
const validCount = (s: string) => /^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 10000;
// เก็บข้อความขณะพิมพ์ แปลงเป็นตัวเลขเมื่อสร้างข้อมูลส่ง
<CountField label="จำนวนคน" value={people} onChange={setPeople} />
<CountField label="จำนวนครัวเรือน" value={households} onChange={setHouseholds} />
{review !== null && (
  <SummaryDialog busy={submitting} error={error} onClose={() => setReview(null)} onConfirm={confirm}>
    {recipient}
    <ItemList lines={lines} />
    {totals}
  </SummaryDialog>
)}
```

ดู [การทดสอบสองปลายทาง](../tests/delivery.browser.mjs) ในชุด `npm run test:integration` เมื่อกำหนด `SFS_PLAYWRIGHT_MODULE` แล้ว
