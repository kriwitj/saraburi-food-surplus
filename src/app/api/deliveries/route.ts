import { validateEvidence } from '@/lib/evidence';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthError, apiError, assertSameOrigin, getActiveUser } from '@/lib/auth';
import { deliverUserStock } from '@/lib/store';

const DeliverSchema = z.object({
  communityId: z.guid(),
  communityName: z.string().trim().min(1).max(250),
  vulnerablePeople: z.number().int().min(1).max(10000),
  households: z.number().int().min(1).max(10000),
  photoUrl: z.string().regex(/^\/api\/photos\/[a-f0-9-]{36}$/).optional(),
  note: z.string().max(500).optional(),
  idempotencyKey: z.uuid(),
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
    if (!['SENDER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN'].includes(user.role)) {
      throw new AuthError('บทบาทของคุณไม่มีสิทธิ์ส่งมอบสินค้า',403);
    }

    const parsed = DeliverSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    await validateEvidence(parsed.data.photoUrl, user.id, 'delivery', true);
    const result = await deliverUserStock({
      deliverer: user,
      ...parsed.data,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    return apiError(err, 409);
  }
}
