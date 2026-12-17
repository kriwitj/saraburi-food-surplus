import { z } from 'zod';
import { assertSameOrigin, AuthError, getSessionUser } from '@/lib/auth';
import { consoleError } from '@/lib/console-http';
import { getPool } from '@/lib/db';
import { listProducts } from '@/lib/store';

async function storeUser() {
  const user = await getSessionUser();
  if (user.role !== 'STORE_STAFF' || !user.branchId) throw new AuthError('เฉพาะเจ้าหน้าที่ร้าน', 403);
  return user;
}

export async function GET() {
  try {
    const activeUser = await storeUser();
    const args = [activeUser.branchId];
    const db = getPool();
    const [branch, staff, history, products] = await Promise.all([
      db.query('SELECT branch_code,branch_name,branch_phone FROM branches WHERE id=$1 AND is_active', args),
      db.query(
        'SELECT id,staff_name,staff_phone,is_active,sort_order FROM branch_staffs WHERE branch_id=$1 ORDER BY sort_order',
        args,
      ),
      db.query(
        `WITH recent AS (
          SELECT * FROM store_declarations WHERE branch_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20
        )
        SELECT d.id,d.mode,d.total_pcs,d.status,d.revision,
          d.declared_on=(now() AT TIME ZONE 'Asia/Bangkok')::date today,
          to_char(d.created_at AT TIME ZONE 'Asia/Bangkok','DD/MM/YYYY HH24:MI') stamp,
          d.staff_id,d.staff_name_snapshot staff_name,'/api/photos/'||d.photo_id photo_url,d.note, lines.rejected, coalesce(lines.items,'[]'::json) items
        FROM store_declarations d
        CROSS JOIN LATERAL (
          SELECT sum(i.rejected_pcs)::int rejected,
            json_agg(json_build_object('productId',i.sku,'quantityPcs',i.quantity,'name',p.product_name)
              ORDER BY p.product_name,i.sku) items
          FROM (
            SELECT coalesce(p.merged_into_id,p.id) sku,sum(i.quantity_pcs)::int quantity,sum(i.rejected_pcs)::int rejected_pcs
            FROM store_declaration_items i JOIN products p ON p.id=i.product_id
            WHERE i.declaration_id=d.id GROUP BY 1
          ) i JOIN products p ON p.id=i.sku
        ) lines
        WHERE d.branch_id=$1 AND (d.declared_on=(now() AT TIME ZONE 'Asia/Bangkok')::date
          OR d.status='READY_FOR_PICKUP' OR d.id IN (SELECT id FROM recent))
        ORDER BY d.created_at DESC,d.id DESC`,
        args,
      ),
      listProducts(),
    ]);
    if (!branch.rowCount) throw new AuthError('สาขาไม่ได้เปิดใช้งาน', 403);
    return Response.json(
      { activeUser, products, shop: { ...branch.rows[0], staff: staff.rows, history: history.rows } },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return consoleError(error);
  }
}

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[ ()-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, 'กรุณาตรวจสอบเบอร์โทรศัพท์'));
const qty = z.number().int().min(1).max(100000);
const declarationNote = z.string().trim().max(500).optional();
const declarationPhoto = z.string().regex(/^\/api\/photos\/[a-f0-9-]{36}$/);
const declaration = z.strictObject({
  action: z.literal('declare'),
  staffId: z.guid(),
  photoUrl: declarationPhoto,
  note: declarationNote,
  mode: z.literal('SUMMARY'),
  total: qty,
});
const itemized = z
  .array(z.strictObject({ productId: z.guid(), quantityPcs: qty }))
  .min(1)
  .max(500);
const edit = z.strictObject({
  action: z.literal('edit'),
  id: z.guid(),
  revision: z.number().int().positive(),
  photoUrl: declarationPhoto.optional(),
  note: declarationNote,
  mode: z.literal('SUMMARY'),
  total: qty,
});
const schema = z.union([
  edit,
  edit.omit({ total: true }).extend({ mode: z.literal('ITEMIZED'), items: itemized }),
  z.strictObject({ action: z.literal('order'), id: z.guid(), direction: z.enum(['up', 'down']) }),
  z.strictObject({ action: z.literal('phone'), phone }),
  z.strictObject({
    action: z.literal('staff_status'),
    id: z.guid(),
    active: z.boolean(),
    reason: z.string().trim().min(8).max(500),
  }),
  z.strictObject({
    action: z.literal('staff'),
    id: z.guid().optional(),
    name: z.string().trim().min(1).max(150),
    phone,
    active: z.boolean(),
    reason: z.string().trim().max(500).optional(),
  }),
  declaration,
  declaration.omit({ total: true }).extend({
    mode: z.literal('ITEMIZED'),
    items: z
      .array(z.strictObject({ productId: z.guid(), quantityPcs: qty }))
      .min(1)
      .max(500),
  }),
]);

export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    const user = await storeUser();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) throw new AuthError('กรุณาตรวจสอบข้อมูล เบอร์โทร จำนวน และหลักฐานให้ครบถ้วน', 400);
    const v = parsed.data;
    const branch = user.branchId;
    const c = await getPool().connect();
    try {
      await c.query('BEGIN');
      const lockedBranch = await c.query(
        'SELECT branch_phone FROM branches WHERE id=$1 AND is_active FOR NO KEY UPDATE',
        [branch],
      );
      if (!lockedBranch.rowCount) throw new AuthError('สาขาไม่ได้เปิดใช้งาน', 403);
      let entity = branch;
      let before: unknown = null;
      let after: unknown = null;
      let reason: string | null = null;
      if (v.action === 'phone') {
        before = { has_branch_phone: !!lockedBranch.rows[0].branch_phone };
        await c.query('UPDATE branches SET branch_phone=$2 WHERE id=$1', [branch, v.phone]);
        after = { has_branch_phone: true };
      } else if (v.action === 'order') {
        const order = await c.query(
          'SELECT id,sort_order FROM branch_staffs WHERE branch_id=$1 ORDER BY sort_order',
          [branch],
        );
        const index = order.rows.findIndex((row) => row.id === v.id);
        if (index < 0) throw new AuthError('ไม่พบผู้ติดต่อ', 404);
        const current = order.rows[index];
        const neighbor = order.rows[index + (v.direction === 'up' ? -1 : 1)];
        before = { sort_order: current.sort_order };
        after = { sort_order: neighbor?.sort_order ?? current.sort_order };
        if (neighbor) {
          await c.query('UPDATE branch_staffs SET sort_order=-1 WHERE id=$1', [current.id]);
          await c.query('UPDATE branch_staffs SET sort_order=$2 WHERE id=$1', [
            neighbor.id,
            current.sort_order,
          ]);
          await c.query('UPDATE branch_staffs SET sort_order=$2 WHERE id=$1', [
            current.id,
            neighbor.sort_order,
          ]);
        }
        entity = current.id;
      } else if (v.action === 'staff_status') {
        const existing = await c.query(
          'SELECT is_active,sort_order FROM branch_staffs WHERE branch_id=$1 AND id=$2',
          [branch, v.id],
        );
        if (!existing.rowCount) throw new AuthError('ไม่พบผู้ติดต่อ', 404);
        before = existing.rows[0];
        const updated = await c.query(
          'UPDATE branch_staffs SET is_active=$3 WHERE branch_id=$1 AND id=$2 RETURNING is_active,sort_order',
          [branch, v.id, v.active],
        );
        after = updated.rows[0];
        reason = v.reason;
        entity = v.id;
      } else if (v.action === 'staff') {
        if (v.id) {
          const existing = await c.query(
            'SELECT is_active,sort_order FROM branch_staffs WHERE branch_id=$1 AND id=$2',
            [branch, v.id],
          );
          before = existing.rows[0] ?? null;
          if (existing.rowCount && existing.rows[0].is_active !== v.active) {
            if (!v.reason || v.reason.length < 8)
              throw new AuthError('กรุณาระบุเหตุผลเปลี่ยนสถานะผู้ติดต่ออย่างน้อย 8 ตัวอักษร', 400);
            reason = v.reason;
          }
        }
        const values = [branch, v.name, v.phone, v.active];
        const staff = v.id
          ? await c.query(
              `UPDATE branch_staffs SET staff_name=$2,staff_phone=$3,is_active=$4
          WHERE branch_id=$1 AND id=$5 RETURNING id,is_active,sort_order`,
              [...values, v.id],
            )
          : await c.query(
              'INSERT INTO branch_staffs(branch_id,staff_name,staff_phone,is_active,sort_order) SELECT $1::uuid,$2,$3,$4,coalesce(max(sort_order),0)+1 FROM branch_staffs WHERE branch_id=$1 RETURNING id,is_active,sort_order',
              values,
            );
        if (!staff.rowCount) throw new AuthError('ไม่พบผู้ติดต่อ', 404);
        entity = staff.rows[0].id;
        after = { is_active: staff.rows[0].is_active, sort_order: staff.rows[0].sort_order };
      } else {
        const items = v.mode === 'ITEMIZED' ? v.items : [];
        const total = v.mode === 'SUMMARY' ? v.total : items.reduce((sum, i) => sum + i.quantityPcs, 0);
        if (total > 100000 || new Set(items.map((i) => i.productId)).size !== items.length)
          throw new AuthError('จำนวนเกินกำหนดหรือมีสินค้าซ้ำ', 400);
        const photo = v.photoUrl ? z.guid().parse(v.photoUrl.split('/').pop()) : null;
        if (v.action === 'edit') {
          if (
            photo &&
            !(
              await c.query(
                "SELECT 1 FROM evidence_photos WHERE id=$1 AND branch_id=$2 AND owner_id=$3 AND purpose='declaration'",
                [photo, branch, user.id],
              )
            ).rowCount
          )
            throw new AuthError('กรุณาเลือกหลักฐานที่อัปโหลดจากบัญชีนี้', 400);
          const existing = await c.query(
            `SELECT d.mode,d.total_pcs,d.revision,coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',i.product_id,'quantity_pcs',i.quantity_pcs) ORDER BY i.product_id) FROM store_declaration_items i WHERE i.declaration_id=d.id),'[]') items
              FROM store_declarations d WHERE d.branch_id=$1 AND d.id=$2`,
            [branch, v.id],
          );
          before = existing.rows[0] ?? null;
          const result = await c.query(
            `UPDATE store_declarations SET mode=$4,total_pcs=$5,revision=revision+1,
                     note=CASE WHEN $6::text IS NULL THEN note ELSE NULLIF($6,'') END,
                     photo_id=coalesce($7::uuid,photo_id)
              WHERE branch_id=$1 AND id=$2 AND revision=$3 AND status='READY_FOR_PICKUP' RETURNING id`,
            [branch, v.id, v.revision, v.mode, total, v.note ?? null, photo],
          );
          if (!result.rowCount) throw new AuthError('รายการถูกนำไปดำเนินการหรือแก้ไขแล้ว กรุณาโหลดใหม่', 409);
          entity = v.id;
          await c.query('DELETE FROM store_declaration_items WHERE declaration_id=$1', [entity]);
        } else {
          if (!lockedBranch.rows[0].branch_phone)
            throw new AuthError('กรุณาระบุเบอร์โทรสาขาและผู้ติดต่อที่เปิดใช้งาน', 400);
          const result = await c.query(
            `INSERT INTO store_declarations(branch_id,created_by,staff_id,photo_id,mode,total_pcs,staff_name_snapshot,note)
            SELECT $1::uuid,$2::uuid,s.id,p.id,$5,$6,s.staff_name,NULLIF($7,'') FROM branch_staffs s JOIN evidence_photos p ON p.branch_id=s.branch_id
            WHERE s.branch_id=$1 AND s.id=$3 AND s.is_active AND p.id=$4 AND p.owner_id=$2 AND p.purpose='declaration'
            RETURNING id`,
            [branch, user.id, v.staffId, photo, v.mode, total, v.note ?? null],
          );
          if (!result.rowCount) throw new AuthError('กรุณาตรวจสอบผู้ติดต่อที่เปิดใช้งานและรูปของสาขา', 400);
          entity = result.rows[0].id;
        }
        after = {
          mode: v.mode,
          total_pcs: total,
          items: items.map((i) => ({ product_id: i.productId, quantity_pcs: i.quantityPcs })),
        };
        for (const item of items) {
          if (
            !(
              await c.query(
                `INSERT INTO store_declaration_items(declaration_id,product_id,quantity_pcs)
            SELECT $1,id,$3 FROM products WHERE id=$2 AND merged_into_id IS NULL`,
                [entity, item.productId, item.quantityPcs],
              )
            ).rowCount
          )
            throw new AuthError('ข้อมูลสินค้าเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
        }
      }
      await c.query(
        'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data,reason) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [
          user.id,
          'STORE_' + v.action.toUpperCase(),
          {
            phone: 'branches',
            staff: 'branch_staffs',
            staff_status: 'branch_staffs',
            order: 'branch_staffs',
            declare: 'store_declarations',
            edit: 'store_declarations',
          }[v.action],
          entity,
          JSON.stringify(before),
          JSON.stringify(after),
          reason,
        ],
      );
      await c.query('COMMIT');
      return Response.json({ id: entity });
    } catch (error) {
      await c.query('ROLLBACK');
      throw error;
    } finally {
      c.release();
    }
  } catch (error) {
    return consoleError(error);
  }
}
