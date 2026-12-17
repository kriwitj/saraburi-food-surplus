import type { PoolClient } from 'pg';
import type { createPickupBatch } from './store';
import { AuthError } from './auth';

// Called after the idempotency check, inside the same transaction as stock creation.
export async function reconcileDeclaration(
  c: PoolClient,
  input: Parameters<typeof createPickupBatch>[0],
  batchId: string,
  passed: boolean,
) {
  // The pickup FK already holds KEY SHARE. NO KEY UPDATE serializes receivers
  // without upgrading two concurrent FK locks to incompatible exclusive locks.
  const branch = await c.query(
    'SELECT district_id FROM branches WHERE id=$1 AND is_active FOR NO KEY UPDATE',
    [input.branchId],
  );
  if (
    !branch.rowCount ||
    (input.receiver.role !== 'PROVINCE_ADMIN' && branch.rows[0].district_id !== input.receiver.districtId)
  )
    throw new AuthError('สาขาไม่อยู่ในสิทธิ์', 403);
  if (input.noGoodsFlag) return;
  const {
    rows: [ready],
  } = await c.query(
    `SELECT id,mode,revision FROM store_declarations
    WHERE branch_id=$1 AND declared_on=(now() AT TIME ZONE 'Asia/Bangkok')::date AND status='READY_FOR_PICKUP'
      AND ($2::uuid IS NULL OR id=$2) ORDER BY created_at,id LIMIT 1 FOR UPDATE`,
    [input.branchId, input.declarationId ?? null],
  );
  if (ready?.id !== input.declarationId || (ready && ready.revision !== (input.declarationRevision ?? 1)))
    throw new AuthError('รายการรอรับเปลี่ยนแล้ว กรุณาโหลดใหม่และตรวจสอบสาขาที่หน้าสแกนรับเข้า', 409);
  if (!ready) return;
  if (ready.mode === 'ITEMIZED') {
    const cart = new Map<string, number>();
    for (const i of input.items) cart.set(i.productId, (cart.get(i.productId) ?? 0) + i.quantityPcs);
    const lines = await c.query(
      `SELECT i.product_id,i.quantity_pcs,coalesce(p.merged_into_id,p.id) sku
      FROM store_declaration_items i JOIN products p ON p.id=i.product_id
      WHERE declaration_id=$1 ORDER BY i.product_id FOR SHARE OF p`,
      [ready.id],
    );
    const declared = new Set(lines.rows.map((line) => line.sku));
    for (const item of input.items) {
      if (!item.supplemental) continue;
      const product = await c.query(
        'SELECT id FROM products WHERE id=$1 AND merged_into_id IS NULL FOR SHARE',
        [item.productId],
      );
      if (!product.rowCount || declared.has(item.productId))
        throw new AuthError('รายการเพิ่มเติมซ้ำกับสินค้าที่ร้านแจ้งหรือสินค้าเปลี่ยนแล้ว', 400);
      cart.set(item.productId, (cart.get(item.productId) ?? 0) - item.quantityPcs);
    }
    for (const line of lines.rows) {
      const requested = cart.get(line.sku) ?? 0;
      const taken = Math.min(line.quantity_pcs, requested);
      cart.set(line.sku, requested - taken);
      await c.query(
        'UPDATE store_declaration_items SET rejected_pcs=$3 WHERE declaration_id=$1 AND product_id=$2',
        [ready.id, line.product_id, passed ? line.quantity_pcs - taken : line.quantity_pcs],
      );
    }
    if ([...cart.values()].some((n) => n > 0))
      throw new AuthError('สินค้าหรือจำนวนเกินรายการที่ร้านแจ้ง', 400);
  }
  await c.query('UPDATE store_declarations SET pickup_batch_id=$2,status=$3 WHERE id=$1', [
    ready.id,
    batchId,
    passed ? 'PICKED_UP' : 'RETURNED_REJECTED',
  ]);
}
