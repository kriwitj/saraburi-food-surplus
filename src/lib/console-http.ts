import { z } from 'zod';
import { unstable_rethrow } from 'next/navigation';
import { apiError, AuthError } from './auth';
export function consoleError(error:unknown) {
  unstable_rethrow(error);
  if(error instanceof z.ZodError)return apiError(new AuthError(error.issues[0]?.message??'ข้อมูลไม่ถูกต้อง',400));
  const code=error&&typeof error==='object'&&'code' in error?error.code:null;
  if(code==='23505')return apiError(new AuthError('รหัสหรือชื่อผู้ใช้นี้มีอยู่แล้ว',409));
  if(code==='23503'||code==='23514')return apiError(new AuthError('ข้อมูลอ้างอิงไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',400));
  if(!(error instanceof AuthError))console.error('[console]',error instanceof Error?error.message:'Unknown server error');
  return apiError(error,500);
}
