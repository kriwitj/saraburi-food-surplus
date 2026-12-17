import { getPool } from '@/lib/db';
import { validateEvidence } from '@/lib/evidence';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthError, apiError, assertSameOrigin, getActiveUser } from '@/lib/auth';
import { createPickupBatch } from '@/lib/store';

const PickupSchema = z.object({
  branchId: z.guid(),
  declarationId: z.guid().optional(),
  declarationRevision: z.number().int().positive().optional(),
  noGoodsFlag: z.boolean().default(false),
  qualityAcknowledged: z.boolean().optional(),
  checkPackaging: z.boolean(),
  checkExpiry: z.boolean(),
  checkStorage: z.boolean(),
  photoUrl: z
    .string()
    .regex(/^\/api\/photos\/[a-f0-9-]{36}$/)
    .optional(),
  note: z.string().max(500).optional(),
  idempotencyKey: z.uuid(),
  items: z
    .array(
      z.object({
        productId: z.guid(),
        supplemental: z.boolean().optional(),
        quantityPcs: z.number().int().positive(),
        expiryDate: z.iso.date().optional(),
        weightOverrideGrams: z.number().int().min(1).max(50000).optional(),
      }),
    )
    .default([]),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await getActiveUser();
    if (!['RECEIVER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN'].includes(user.role)) {
      throw new AuthError('บทบาทของคุณไม่มีสิทธิ์บันทึกรับสินค้า',403);
    }

    const parsed = PickupSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.noGoodsFlag && (parsed.data.declarationId || parsed.data.items.length))
      return NextResponse.json({ error: 'วันไม่มีสินค้าต้องไม่มีรายการรับ' }, { status: 400 });
    if (!parsed.data.noGoodsFlag && parsed.data.items.length === 0) {
      return NextResponse.json(
        { error: 'กรุณาสแกนสินค้าอย่างน้อย 1 รายการ หรือเลือก "วันนี้ไม่มีสินค้า"' },
        { status: 400 },
      );
    }

    const { noGoodsFlag, qualityAcknowledged } = parsed.data;
    if (!noGoodsFlag && !qualityAcknowledged)
      return NextResponse.json({ error: 'กรุณายืนยันคุณภาพก่อนรับเข้าสต็อก' }, { status: 400 });
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
    if (parsed.data.items.some((i) => i.expiryDate && i.expiryDate < today) && parsed.data.checkExpiry)
      return NextResponse.json(
        { error: 'มีสินค้าหมดอายุ กรุณาบันทึกไม่ผ่านเกณฑ์และส่งคืน' },
        { status: 400 },
      );
    const branch = await getPool().query('SELECT district_id FROM branches WHERE id=$1 AND is_active=TRUE', [
      parsed.data.branchId,
    ]);
    if (!branch.rows[0] || (user.role !== 'PROVINCE_ADMIN' && branch.rows[0].district_id !== user.districtId))
      throw new AuthError('สาขาไม่อยู่ในพื้นที่รับผิดชอบ',403);
    await validateEvidence(parsed.data.photoUrl, user.id, 'pickup', !parsed.data.noGoodsFlag);
    const result = await createPickupBatch({
      receiver: user,
      ...parsed.data,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    return apiError(err, 400);
  }
}
