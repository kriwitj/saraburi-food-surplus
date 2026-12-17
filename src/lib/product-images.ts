import 'server-only';
import type { PoolClient } from 'pg';
import { getPool } from './db';
import { AuthError } from './auth';

export async function verifyProductImage(
  imageId: string | null | undefined,
  userId: string,
  client?: PoolClient,
) {
  if (!imageId) return;
  const result = await (client ?? getPool()).query(
    'SELECT 1 FROM product_images WHERE id=$1 AND owner_id=$2',
    [imageId, userId],
  );
  if (!result.rowCount) throw new AuthError('กรุณาเลือกรูปสินค้าที่อัปโหลดด้วยบัญชีนี้', 400);
}
