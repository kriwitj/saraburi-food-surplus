import { z } from 'zod';
import { getActiveUser } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { consoleError } from '@/lib/console-http';
import { kinds, statuses } from '@/lib/field-history';

const filters = z.strictObject({
  kind: z.enum(Object.keys(kinds)).optional(),
  status: z.enum(Object.keys(statuses)).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
const limit = 20;
export async function GET(request: Request) {
  try {
    const user = await getActiveUser();
    // Accept keys, not localized labels, in query strings.
    const { kind, status, page } = filters.parse(Object.fromEntries(new URL(request.url).searchParams));
    const result = await getPool().query(
      `
      SELECT t.id,t.kind,t.status,t.occurred_at,t.pieces,t.grams::float8 grams,
        coalesce(d.community_name_snapshot,t.branch_names) place,
        (t.kind='transfer' AND t.target_id=$1) incoming
      FROM v_console_transactions t
      LEFT JOIN deliveries d ON t.kind='delivery' AND d.id=t.id
      WHERE (t.actor_id=$1 OR (t.kind='transfer' AND t.target_id=$1))
        AND ($2::text IS NULL OR t.kind=$2) AND ($3::text IS NULL OR t.status=$3)
      ORDER BY t.occurred_at DESC,t.kind,t.id LIMIT $4 OFFSET $5
    `,
      [user.id, kind, status, limit + 1, (page - 1) * limit],
    );
    return Response.json(
      { rows: result.rows.slice(0, limit), hasMore: result.rows.length > limit },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return consoleError(error);
  }
}
