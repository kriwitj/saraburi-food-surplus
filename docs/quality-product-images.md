# เช็คสินค้าและยืนยันคุณภาพ

## ลำดับหน้ารับอาหาร

| หน้าจอ | เงื่อนไขและผลของการกดปุ่ม |
| --- | --- |
| 2/3 เช็คสินค้า | `cart` เก็บสินค้า จำนวน และน้ำหนักที่แก้ไขได้ กดดึงรายการจากร้านแล้วปรับลดหรือลบได้ สแกนสินค้าใหม่เพิ่มเติมได้ ระบบจำกัดจำนวนสินค้าเดิมตามที่ร้านแจ้ง กดถัดไปเมื่อมีสินค้าอย่างน้อยหนึ่งรายการ |
| 3/3 สรุปข้อมูล | ดูจำนวนรายการ ชิ้น กรัม และส่วนต่างของรายการจากร้าน แนบรูปรับให้เสร็จ กด **ยืนยันเข้ารับ** เพื่อเปิด `qualityOpen` ขั้นนี้ไม่เรียก API รับเข้า |
| ยืนยันคุณภาพ | แสดงยอดและคำเตือน 4 ข้อ ตรวจสภาพอาหารและบรรจุภัณฑ์ วันที่บนฉลาก การจัดเก็บ และรับทราบข้อห้ามส่งต่อ กด **ยืนยันและรับเข้า** ครั้งเดียวเพื่อยืนยันทุกข้อ |
| กลับไปแก้ไข | ปิดหน้าต่างและอยู่ที่ขั้น 3 โดยเก็บตะกร้า รูปรับ และหมายเหตุไว้ หากต้องการแก้จำนวนกดย้อนกลับที่หัวหน้าจอ |
| ส่งคืน | หากไม่ผ่านให้ลดจำนวนหรือลบสินค้าที่ไม่ผ่านในขั้น 2 หรือเลือกคืนทั้งหมดในหน้าต่าง กดยืนยันคืน ระบบไม่เพิ่มสต็อกของล็อตที่คืนทั้งหมด |
| วันไม่มีสินค้า (Desktop) | บันทึกผ่าน `/operations/receive` ไม่ต้องแนบรูปรับหรือตรวจคุณภาพ ระบบบันทึกการเข้าตรวจโดยไม่มีสินค้าเข้าคลัง |

ดู [หน้ารับอาหาร](../src/app/(field)/field/receive/page.tsx) และ [QualityModal](../src/components/QualityModal.tsx) ซึ่งใช้ native dialog บล็อกการกดหน้าด้านหลัง ระหว่างส่งคำขอปิดปุ่มยืนยันและย้อนกลับ หาก API ตอบผิดพลาดจะแสดงข้อผิดพลาดในหน้าต่าง

## PostgreSQL และ API

ใช้ `npm run db:migrate` เพื่อรัน [006-product-images-quality.sql](../db/migrations/006-product-images-quality.sql) เพิ่ม `product_images` และ `products.image_id` แบบ UUID ที่เป็น NULL ได้ เก็บการรับทราบใน `pickup_batches.quality_acknowledged` รายการเก่าและวันไม่มีสินค้ามีค่า NULL

- [POST /api/pickups](../src/app/api/pickups/route.ts) ต้องส่ง `qualityAcknowledged: true` เมื่อมีสินค้า พร้อม `checkPackaging`, `checkExpiry`, `checkStorage` และรูปรับของผู้ใช้จริง คำขอรับที่ผ่านทั้งสามข้อเท่านั้นจึงเพิ่มสต็อก คงการป้องกันรับซ้ำด้วย `idempotencyKey` สำหรับลูกค้ารุ่นเก่าต้องอัปเดตก่อนส่งรายการใหม่ คิวเก่าที่ไม่มีการรับทราบจะถูกปฏิเสธและต้องตรวจสอบก่อนส่งใหม่
- หากร้านแจ้งแยกรายการ ระบบส่ง `supplemental: true` เฉพาะสินค้าที่สแกนเพิ่มนอกใบแจ้ง [การตรวจรับ](../src/lib/handover.ts) ตรวจสินค้าเพิ่มเติมกับทะเบียนและห้ามใช้ธงนี้เพื่อเพิ่มยอดรหัสเดิมเกินที่ร้านแจ้ง
- [POST /api/photos](../src/app/api/photos/route.ts) ส่ง multipart `purpose=product` กับ `file` JPEG, PNG หรือ WebP ไม่เกิน 10 MB ระบบสร้าง JPEG ยาวไม่เกิน 640 พิกเซลและคืน `imageId` แยกจากหลักฐานรับของ รูปที่อัปโหลดแล้วแต่ยังไม่ได้ผูกสินค้าดูได้โดยผู้อัปโหลดเท่านั้น
- [POST /api/products](../src/app/api/products/route.ts) และ [POST /api/console/master](../src/lib/console-mutations.ts) รับ `imageId` เมื่อสร้างหรือแก้สินค้า การแก้ไขโดยไม่ส่งฟิลด์นี้คงรูปเดิม ส่ง null เพื่อถอดรูป เมื่อต้องการเปลี่ยนรูปให้อัปโหลดด้วยบัญชีที่บันทึก การถอดรูปไม่ลบไฟล์ในฐานข้อมูล
- [GET /api/products/images/[id]](../src/app/api/products/images/%5Bid%5D/route.ts) อ่านรูปของสินค้ากลางได้เมื่อเข้าสู่ระบบ ควรใช้รูปผลิตภัณฑ์ที่ไม่มีข้อมูลส่วนบุคคล

## ตัวอย่างใช้ใน Client Component

```tsx
import { QualityModal } from '@/components/QualityModal';
import { ProductImage } from '@/components/ProductImage';

// ภายในหน้า ReceivePage
<ProductImage imageId={c.product.imageId} name={c.product.name} />

{qualityOpen && (
  <QualityModal count={cart.length} pieces={totalPieces} grams={totalGrams}
    busy={submitting} error={qualityError}
    onClose={() => setQualityOpen(false)}
    onConfirm={handleConfirm} />
)}
```

[ProductImage และ ProductImageField](../src/components/ProductImage.tsx) ใช้ร่วมกันในหน้ามือถือและหลังบ้าน เมื่อไม่มีรหัสรูปจะแสดง **ไม่มีรูป** โดยไม่ส่งคำขอ เมื่อโหลดไฟล์ผิดพลาดจะแสดง **ไม่พบรูป** แทนภาพเสีย
