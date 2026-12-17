import type { Metadata } from 'next';
import Link from 'next/link';
import { AppSplash } from '@/components/AppSplash';

export const metadata: Metadata = {
  title: 'เปิดแอป | Saraburi Food Surplus',
  robots: { index: false, follow: false },
};

export default function HomeScreenPage() {
  return <>
    <AppSplash/>
    <noscript><style>{'.app-splash { display: none !important; }'}</style></noscript>
    <main className="min-h-dvh flex flex-col items-center justify-center gap-5 bg-[#f7faf6] p-6 text-center">
      <h1 className="text-xl font-semibold text-emerald-900">Saraburi Food Surplus</h1>
      <p className="text-sm text-slate-600">กำลังเปิดพื้นที่ทำงานของคุณ…</p>
      <Link href="/workspace" className="landing-button landing-button-green">เข้าใช้งานระบบ</Link>
      <Link href="/" className="text-xs text-emerald-700 underline">กลับหน้าโครงการ</Link>
    </main>
  </>;
}
