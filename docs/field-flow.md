# โครงหน้าปฏิบัติงานและประวัติส่วนตัว

## การนำทาง

[MobileShell](../src/components/MobileShell.tsx) อ่านเส้นทางจาก `usePathname()` ภายใน [FieldAppFrame](../src/components/FieldAppFrame.tsx) และใช้ AppProvider เดิมเพื่อรักษาสต็อกและคิวรอส่งระหว่างเปลี่ยนหน้า

| กลุ่ม | เส้นทาง | การจัดวาง |
| --- | --- | --- |
| ภาพรวม | `/field`, `/field/history`, `/field/settings`, คู่มือ `/install` เมื่อเข้าสู่ระบบ | หัวแอป → เนื้อหาเลื่อนได้ → เมนู 5 แท็บ |
| ทำรายการ | `/field/receive`, `/field/transfer`, `/field/deliver` | ย้อนกลับและชื่อขั้น → เนื้อหาเลื่อนได้ → แถบคำสั่งเมื่อมีงานให้บันทึก |

[FieldFlow](../src/components/FieldFlow.tsx) อยู่ภายในกรอบ `.field-workspace` ซึ่งตรึงกับ Visual Viewport แถวบนใช้ `sticky top-0` แถวล่างใช้ `shrink-0` เพื่อกันพื้นที่ตามความสูงจริงของข้อความและปุ่ม จึงไม่ต้องประมาณพื้นที่ทับซ้อนด้วย padding คงที่ เมื่อแถบ Safari หรือแป้นพิมพ์เปลี่ยนขนาด ส่วนกลางจะปรับความสูงตามพื้นที่ที่เหลือ กรอบและแถบทั้งสองเผื่อ safe area ตาม [globals.css](../src/app/globals.css)

## Component และเงื่อนไข

| ส่วน | Props หรือ State | พฤติกรรม |
| --- | --- | --- |
| [UnifiedStepHeader](../src/components/UnifiedStepHeader.tsx) | `title`, `step?`, `steps?`, `onBack?`, `busy?` | แถบสีเขียวหนึ่งแถวรวมปุ่มย้อนกลับ ชื่อขั้น และ Stepper แบบย่อ รองรับ Safe Area ย้อนระหว่างขั้นโดยเก็บข้อมูลไว้ ออกจากขั้นแรกกลับสต็อก |
| FlowActionBar | `label`, `onAction`, `disabled`, `hint?`, `danger?`, `busy?`, `next` | แสดงสาเหตุที่ยังทำต่อไม่ได้ ใช้สีแดงเมื่อยืนยันคืน ปิดการกดระหว่างอัปโหลดและบันทึก |
| FieldHistory | `kind`, `status`, `page`, `revision` | รีเซ็ตหน้าที่ 1 เมื่อเปลี่ยนตัวกรอง แสดงสถานะโหลด ว่าง และผิดพลาด ยกเลิกคำขอเก่าเมื่อเปลี่ยนตัวกรอง |

[รับอาหาร](../src/app/(field)/field/receive/page.tsx) ต้องเลือกสาขาก่อน เช็คสินค้าในขั้น 2 แล้วแนบรูปรับในขั้น 3 ก่อนเปิด[หน้าต่างยืนยันคุณภาพ](quality-product-images.md) โดยต้องมีสินค้าอย่างน้อยหนึ่งรายการ [ส่งมอบ](../src/components/DeliverTransferView.tsx) ต้องเลือกสินค้า ชุมชน จำนวนคนและครัวเรือน และรูปส่งมอบ ส่วนการโอนต้องเลือกผู้รับช่วงต่อเอง

หน้า `/field/receive` และ `/field/deliver` ส่งชื่อขั้นและพฤติกรรมย้อนกลับผ่าน `FieldFlow` ซึ่งจัดวาง `UnifiedStepHeader` ให้โดยตรง

```tsx
const receiveSteps = ['เลือกสาขา', 'เช็คสินค้า', 'สรุปข้อมูล'] as const;
const deliverySteps = ['เลือกสินค้า', 'เลือกปลายทาง', 'ตรวจสอบและส่ง'] as const;

<FieldFlow
  title={receiveSteps[receiveStep - 1]}
  step={receiveStep}
  steps={receiveSteps}
  busy={receiving}
  onBack={() => {
    if (receiveStep > 1) setReceiveStep(receiveStep - 1);
    else exitReceive();
  }}
>
  {receiveContent}
</FieldFlow>

<FieldFlow
  title={deliverySteps[deliveryStep - 1]}
  step={deliveryStep}
  steps={deliverySteps}
  busy={delivering}
  onBack={() => {
    if (deliveryStep > 1) setDeliveryStep(deliveryStep === 3 ? 2 : 1);
    else exitDelivery();
  }}
>
  {deliveryContent}
</FieldFlow>
```

`exitReceive` และ `exitDelivery` คือ callback ของแต่ละหน้าที่ล้างแบบฟอร์มแล้วกลับ `/field` เมื่อกดย้อนจากขั้นแรก

ตัวอย่างการใช้แถบทั้งสองผ่าน FieldFlow ใน Client Component

```tsx
'use client';
import { useState } from 'react';
import { FieldFlow } from '@/components/FieldFlow';

export function Review({ save }: { save: () => Promise<void> }) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <FieldFlow title="ตรวจสอบรายการ" busy={busy} action={{
      label: 'ยืนยัน', disabled: !confirmed,
      hint: confirmed ? undefined : 'กรุณาตรวจสอบรายการ',
      onAction: async () => {
        setBusy(true);
        try { await save(); } finally { setBusy(false); }
      },
    }}>
      <label><input type="checkbox" checked={confirmed}
        onChange={e => setConfirmed(e.target.checked)} /> ตรวจสอบแล้ว</label>
    </FieldFlow>
  );
}
```

## ประวัติ

[หน้าแสดงผล](../src/app/(field)/field/history/page.tsx) ใช้ [Route Handler](../src/app/api/field/history/route.ts) และ PostgreSQL view เดิม `v_console_transactions` ไม่ต้องเปลี่ยน schema ผู้ใช้เห็นเฉพาะรายการที่ทำเองและรายการที่รับโอน แม้เป็นผู้ดูแลระบบ การส่งมอบโดยบุคคลอื่นจะอยู่ในประวัติผู้ส่งมอบ แสดงเวลาไทย สาขาหรือชุมชน จำนวนชิ้น กรัม และสถานะ รายการออฟไลน์จะแสดงในประวัติหลังเซิร์ฟเวอร์ยืนยัน

```ts
import type { FieldResults } from '@/lib/field-history';

export async function loadPickups(page: number, signal: AbortSignal): Promise<FieldResults> {
  const params = new URLSearchParams({ kind: 'pickup', status: 'RECEIVED', page: String(page) });
  const res = await fetch('/api/field/history?' + params, { cache: 'no-store', signal });
  if (!res.ok) throw new Error('โหลดประวัติไม่ได้');
  return res.json();
}
```

ละเว้นตัวกรองเพื่อดูทั้งหมด หน้าละ 20 รายการ เรียงใหม่ไปเก่า ใช้ `hasMore` เพื่อเปิดปุ่มหน้าถัดไป ค่า `kind` และ `status` อยู่ใน [field-history.ts](../src/lib/field-history.ts) ไม่มีตัวเลือกผู้ใช้จากฝั่งไคลเอนต์ รายงานและ Excel สำหรับผู้ดูแลอยู่ที่ `/admin/reports`
