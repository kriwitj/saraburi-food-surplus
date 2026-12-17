'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
export function WorkspaceEntry({admin,view}:{admin:boolean;view:'field'|'desktop'|'auto'}) {
  const router=useRouter();const desktop=admin?'/admin/dashboard':'/operations/stock';
  useEffect(()=>{router.replace(view==='field'?'/field':view==='desktop'?desktop:window.matchMedia('(min-width: 1024px)').matches?desktop:'/field');},[router,view,desktop]);
  return <main className="min-h-dvh flex flex-col items-center justify-center p-6 gap-5"><p className="text-emerald-800">กำลังเปิดพื้นที่ทำงานของคุณ...</p><div className="flex gap-3"><Link className="console-secondary" href="/field">มือถือ / แท็บเล็ต</Link><Link className="console-primary" href={desktop}>Desktop Console</Link></div></main>;
}
