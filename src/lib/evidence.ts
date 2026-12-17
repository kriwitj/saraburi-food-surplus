import 'server-only';
import { getPool } from './db';
export async function validateEvidence(url: string | undefined, userId: string, purpose: 'pickup' | 'delivery', required = true) {
  if (!url && !required) return;
  const match = url?.match(/^\/api\/photos\/([a-f0-9-]{36})$/);
  if (!match) throw new Error('กรุณาอัปโหลดรูปหลักฐานก่อนบันทึก');
  const result = await getPool().query('SELECT 1 FROM evidence_photos WHERE id=$1 AND owner_id=$2 AND purpose=$3', [match[1], userId, purpose]);
  if (!result.rowCount) throw new Error('ไม่พบรูปหลักฐานของผู้ใช้ หรือรูปไม่ตรงประเภทงาน');
}
