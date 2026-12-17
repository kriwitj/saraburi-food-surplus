import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, assertSameOrigin, getSessionUser } from '@/lib/auth';
import { verifyProductImage } from '@/lib/product-images';
import { createProduct, listProducts } from '@/lib/store';

const CreateProductSchema = z.object({
  imageId:z.guid().nullish(),
  barcode: z.string().trim().min(4).max(64),
  name: z.string().trim().min(1).max(200),
  categoryCode: z.enum(['dairy', 'bakery', 'beverage', 'meat', 'produce', 'other', 'coffee']),
  weightGrams: z.number().int().min(1).max(50000),
});

export async function GET() {
  try { await getSessionUser(); const products = await listProducts(); return NextResponse.json({ products }); } catch (err) { return apiError(err, 503); }
}

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await getSessionUser();
    const parsed = CreateProductSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    await verifyProductImage(parsed.data.imageId,user.id);
    const product = await createProduct({
      ...parsed.data,
      createdBy: user.id,
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err: unknown) {
    return apiError(err, 500);
  }
}
