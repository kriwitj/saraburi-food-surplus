import { getActiveUser } from '@/lib/auth';
import { logSecurityEvent } from '@/lib/monitor-security';
import { findMonitorLogs, monitorCsv } from '@/lib/monitor-query';
import { consoleError } from '@/lib/console-http';

export async function GET(request: Request) {
  try {
    const user = await getActiveUser();
    const data = await findMonitorLogs(new URL(request.url).searchParams, user);
    const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
    if (data.format === 'csv') {
      await logSecurityEvent({
        action: 'LOG_EXPORT',
        actorId: user.id,
        context: 'monitor',
        count: data.rows.length,
        request: request.headers,
      });
      return new Response(monitorCsv(data.rows), {
        headers: {
          ...headers,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="admin-monitor.csv"',
        },
      });
    }
    return Response.json({ rows: data.rows, hasMore: data.hasMore }, { headers });
  } catch (error) {
    return consoleError(error);
  }
}
