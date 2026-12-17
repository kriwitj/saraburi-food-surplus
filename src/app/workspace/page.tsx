import { Suspense } from 'react';
import { redirect, unstable_rethrow } from 'next/navigation';
import { getSessionUser, AuthError } from '@/lib/auth';
import { WorkspaceEntry } from '@/components/WorkspaceEntry';
async function Entry({searchParams}:{searchParams:Promise<{view?:string}>}) {
  const params=await searchParams;const view=params.view==='field'?'field':params.view==='desktop'?'desktop':'auto';
  let user;
  try{user=await getSessionUser();}catch(error){unstable_rethrow(error);if(error instanceof AuthError&&error.status===401)redirect(`/login${view==='auto'?'':`?view=${view}`}`);redirect('/login?unavailable=1');}
  if(user.role==='STORE_STAFF') redirect('/store');
  return <WorkspaceEntry admin={['DISTRICT_ADMIN','PROVINCE_ADMIN'].includes(user.role)} view={view}/>;
}
export default function Page({searchParams}:{searchParams:Promise<{view?:string}>}) {return <Suspense fallback={<p className="p-8 text-center">กำลังเปิดพื้นที่ทำงาน...</p>}><Entry searchParams={searchParams}/></Suspense>;}
