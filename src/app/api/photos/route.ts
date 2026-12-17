import sharp from 'sharp';
import { logSecurityEvent } from '@/lib/monitor-security';
import { apiError, assertSameOrigin, AuthError, getSessionUser } from '@/lib/auth';
import { getPool } from '@/lib/db';
const MAX = 10 * 1024 * 1024;
export async function POST(req: Request) {
  let actorId: string | undefined;
  let validating = true;
  try {
    await assertSameOrigin();
    const user = await getSessionUser();
    actorId = user.id;
    if (!['STORE_STAFF','RECEIVER','SENDER','BOTH','DISTRICT_ADMIN','PROVINCE_ADMIN'].includes(user.role)) throw new AuthError('ไม่มีสิทธิ์อัปโหลด',403);
    // Read with a hard cap even when Content-Length is absent or false.
    if (Number(req.headers.get('content-length')) > MAX + 65536) throw new AuthError('รูปต้องมีขนาดไม่เกิน 10 MB',413);
    const reader = req.body?.getReader();
    if (!reader) throw new Error('ไม่พบไฟล์');
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX + 65536) { await reader.cancel(); throw new AuthError('รูปต้องมีขนาดไม่เกิน 10 MB',413); }
      chunks.push(value);
    }
    const form = await new Request(req.url, { method: 'POST', headers: { 'Content-Type': req.headers.get('content-type') ?? '' }, body: Buffer.concat(chunks) }).formData();
    const file = form.get('file'); const purpose = form.get('purpose');
    if (!(file instanceof File) || !file.size || file.size > MAX || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('รองรับรูป JPEG, PNG หรือ WebP ขนาดไม่เกิน 10 MB');
    if (purpose !== 'product' && (purpose === 'declaration') !== (user.role === 'STORE_STAFF')) throw new AuthError('ไม่มีสิทธิ์อัปโหลดหลักฐานประเภทนี้',403);
    if (purpose !== 'product' && purpose !== 'declaration' && purpose !== 'pickup' && purpose !== 'delivery') throw new Error('ประเภทหลักฐานไม่ถูกต้อง');
    if ((purpose === 'pickup' && user.role === 'SENDER') || (purpose === 'delivery' && user.role === 'RECEIVER')) throw new AuthError('ไม่มีสิทธิ์อัปโหลดหลักฐานประเภทนี้',403);
    const buffer = Buffer.from(await file.arrayBuffer());
    const image = sharp(buffer, { limitInputPixels: 40000000, animated: false });
    const metadata = await image.metadata();
    if (!['jpeg','png','webp'].includes(metadata.format ?? '')) throw new Error('เนื้อหาไฟล์ไม่ใช่รูปที่รองรับ');
    // Re-encode and strip EXIF/GPS instead of serving untrusted original files.
    const sizeLimit=purpose==='product'?640:2000;
    const data = await image.rotate().resize({ width: sizeLimit, height: sizeLimit, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    validating = false;
    if(purpose==='product'){
      const result=await getPool().query('INSERT INTO product_images(owner_id,data) VALUES($1,$2) RETURNING id',[user.id,data]);
      return Response.json({imageId:result.rows[0].id},{status:201});
    }
    const { rows } = await getPool().query('INSERT INTO evidence_photos(owner_id,purpose,data,branch_id) VALUES($1,$2,$3,$4) RETURNING id', [user.id, purpose, data, user.branchId]);
    return Response.json({ photoUrl: `/api/photos/${rows[0].id}` }, { status: 201 });
  } catch(error) {
    const status = error instanceof AuthError ? error.status : validating ? 400 : 500;
    if (actorId && validating && status !== 403) await logSecurityEvent({action:'UPLOAD_REJECTED',actorId,context:'photo',status,request:req.headers});
    return apiError(error,status);
  }
}
