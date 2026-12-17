import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthError, apiError, assertSameOrigin, getActiveUser } from '@/lib/auth';
import { getUserById, transferUserStock } from '@/lib/store';

const TransferSchema = z.object({
  toUserId: z.guid(),
  idempotencyKey: z.uuid(),
  note: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        stockItemId: z.guid(),
        quantityPcs: z.number().int().positive(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await getActiveUser();
    if (!['RECEIVER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN'].includes(user.role)) {
      throw new AuthError('บทบาทของคุณไม่มีสิทธิ์โอนสต็อก',403);
    }

    const parsed = TransferSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const target = await getUserById(parsed.data.toUserId);
    if (!target || !['SENDER','BOTH','DISTRICT_ADMIN'].includes(target.role) || (user.role !== 'PROVINCE_ADMIN' && (!user.districtId || target.districtId !== user.districtId))) throw new AuthError('ผู้รับโอนไม่อยู่ในเครือข่ายพื้นที่หรือไม่มีสิทธิ์ส่งมอบ',403);
    const result = await transferUserStock({
      fromUser: user,
      ...parsed.data,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    return apiError(err, 409);
  }
}
