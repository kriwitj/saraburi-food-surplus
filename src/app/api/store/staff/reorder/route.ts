import { z } from 'zod';
import { assertSameOrigin, AuthError, getSessionUser } from '@/lib/auth';
import { consoleError } from '@/lib/console-http';
import { getPool } from '@/lib/db';

const order = z
  .array(z.guid())
  .min(1)
  .refine((ids) => new Set(ids).size === ids.length);
const schema = z.strictObject({ ids: order, expectedIds: order });

export async function PATCH(request: Request) {
  try {
    await assertSameOrigin();
    const user = await getSessionUser();
    if (user.role !== 'STORE_STAFF' || !user.branchId) throw new AuthError('เฉพาะเจ้าหน้าที่ร้าน', 403);
    const { ids, expectedIds } = schema.parse(await request.json());
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const branch = await client.query(
        'SELECT id FROM branches WHERE id=$1 AND is_active FOR NO KEY UPDATE',
        [user.branchId],
      );
      if (!branch.rowCount) throw new AuthError('สาขาไม่ได้เปิดใช้งาน', 403);
      const current = await client.query<{ id: string; sort_order: number }>(
        'SELECT id,sort_order FROM branch_staffs WHERE branch_id=$1 ORDER BY sort_order',
        [user.branchId],
      );
      if (
        current.rows.length !== expectedIds.length ||
        current.rows.some((row, i) => row.id !== expectedIds[i])
      )
        throw new AuthError('ลำดับผู้ติดต่อเปลี่ยนแล้ว กรุณาลองจัดลำดับใหม่', 409);
      const allowed = new Set(expectedIds);
      if (ids.length !== allowed.size || ids.some((id) => !allowed.has(id)))
        throw new AuthError('รายการผู้ติดต่อไม่ตรงกับสาขา', 400);

      if (ids.some((id, i) => id !== expectedIds[i])) {
        // Use unused temporary positions before assigning positive positions under the unique branch/order index.
        await client.query('UPDATE branch_staffs SET sort_order=-sort_order-1 WHERE branch_id=$1', [
          user.branchId,
        ]);
        await client.query(
          `UPDATE branch_staffs s SET sort_order=positions.idx::int
            FROM unnest($2::uuid[]) WITH ORDINALITY AS positions(id,idx)
            WHERE s.branch_id=$1 AND s.id=positions.id`,
          [user.branchId, ids],
        );
        await client.query(
          `INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data)
           VALUES($1,'STORE_REORDER_STAFF','branches',$2,$3,$4)`,
          [
            user.id,
            user.branchId,
            JSON.stringify({ items: current.rows }),
            JSON.stringify({ items: ids.map((id, i) => ({ id, sort_order: i + 1 })) }),
          ],
        );
      }
      await client.query('COMMIT');
      return Response.json({ ids }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    return consoleError(error);
  }
}
