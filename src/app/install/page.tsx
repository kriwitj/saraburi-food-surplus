import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect, unstable_rethrow } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { FieldAppFrame } from '@/components/FieldAppFrame';
import { FieldBottomNav } from '@/components/FieldBottomNav';
import { InstallGuide } from '@/components/InstallGuide';

export const metadata: Metadata = { title: 'ติดตั้งบนมือถือ | Saraburi Food Surplus' };

function PublicGuide() {
  return <><main><InstallGuide/></main><div className="fixed inset-x-0 bottom-0 z-30 lg:hidden"><FieldBottomNav/></div></>;
}

async function Installation() {
  let user;
  try { user = await getSessionUser(); }
  catch (error) { unstable_rethrow(error); return <PublicGuide/>; }
  if(user.role==='STORE_STAFF') redirect('/store');
  return <FieldAppFrame user={user}><InstallGuide inApp/></FieldAppFrame>;
}

export default function InstallPage() {
  return <Suspense fallback={<PublicGuide/>}><Installation/></Suspense>;
}
