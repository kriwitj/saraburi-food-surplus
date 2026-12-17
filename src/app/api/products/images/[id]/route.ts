import { getSessionUser } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { consoleError } from '@/lib/console-http';
import { z } from 'zod';

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser();
    const { id } = await context.params;
    if (!z.guid().safeParse(id).success) return new Response(null, { status: 404 });
    const { rows } = await getPool().query(
      `SELECT data FROM product_images i WHERE id=$1
      AND (owner_id=$2 OR EXISTS(SELECT 1 FROM products p WHERE p.image_id=i.id))`,
      [id, user.id],
    );
    if (!rows.length) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(rows[0].data), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return consoleError(error);
  }
}
