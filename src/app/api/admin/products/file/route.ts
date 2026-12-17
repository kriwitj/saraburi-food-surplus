import { assertSameOrigin, AuthError, getActiveUser } from '@/lib/auth';
import { logSecurityEvent } from '@/lib/monitor-security';
import { requireAdmin } from '@/lib/console-access';
import { boundedForm, importProducts, productFile } from '@/lib/console-files';
import { consoleError } from '@/lib/console-http';
export async function GET(req: Request) {
  try {
    const user = await getActiveUser();
    requireAdmin(user, true);
    const file = await productFile(new URL(req.url).searchParams.get('format') ?? 'xlsx');
    return new Response(file.body, {
      headers: {
        'Content-Type': file.type,
        'Content-Disposition': `attachment; filename="products.${file.extension}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return consoleError(error);
  }
}
export async function POST(request: Request) {
  let actorId: string | undefined;
  try {
    await assertSameOrigin();
    const user = await getActiveUser();
    requireAdmin(user, true);
    actorId = user.id;
    const form = await boundedForm(request).catch((error) => {
      if (error instanceof AuthError) throw error;
      throw new AuthError('ข้อมูลอัปโหลดไม่ถูกต้อง', 400);
    });
    const file = form.get('file');
    if (!(file instanceof File)) throw new AuthError('กรุณาเลือกไฟล์', 400);
    return Response.json(await importProducts(file, String(form.get('reason') ?? ''), user));
  } catch (error) {
    if (actorId && error instanceof AuthError && [400, 409, 413].includes(error.status)) {
      await logSecurityEvent({
        action: 'UPLOAD_REJECTED',
        actorId,
        context: 'product-import',
        status: error.status,
        request: request.headers,
      });
    }
    return consoleError(error);
  }
}
