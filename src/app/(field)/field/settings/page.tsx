/* eslint-disable @next/next/no-location-assign-relative-destination -- Logout must discard private prefetched state. */
'use client';

import { ActionButton } from '@/components/ActionButton';
import { useState } from 'react';
import Link from 'next/link';
import { Download, LogOut, Settings, UserRound } from 'lucide-react';
import { useApp } from '@/components/AppContext';

export default function SettingsPage() {
  const { data, pendingQueueCount, isOnline } = useApp();
  const user = data?.activeUser;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function logout() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
      window.location.href = '/login?view=field';
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Settings size={20} className="text-emerald-700" />
        ตั้งค่า
      </h2>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <UserRound size={18} />
          บัญชีและพื้นที่รับผิดชอบ
        </h3>
        <dl className="mt-4 space-y-3 text-xs">
          {[
            ['ชื่อเจ้าหน้าที่', user?.fullName],
            ['รหัสเจ้าหน้าที่', user?.code],
            ['บทบาท', user?.roleLabel],
            ['เครือข่าย', user?.networkAffiliation],
            ['พื้นที่รับผิดชอบ', user?.areaLabel],
          ].map(([label, value]) => (
            <div key={label} className="grid grid-cols-[100px_1fr] gap-3">
              <dt className="text-slate-500">{label}</dt>
              <dd className="break-words font-medium text-slate-800">{value || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold">แอปพลิเคชัน</h3>
        <Link
          href="/install"
          className="mt-3 flex min-h-12 items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800"
        >
          <Download size={18} />
          เพิ่มแอปลงหน้าจอหลัก
        </Link>
        <p className="mt-3 text-xs text-slate-500">
          สถานะ: {isOnline ? 'เชื่อมต่อเครือข่าย' : 'ออฟไลน์'} · ค้างส่ง {pendingQueueCount} รายการ
        </p>
        <p className="mt-2 text-[11px] leading-5 text-slate-500">
          กล้องและตำแหน่งปัจจุบันต้องใช้ HTTPS หรือ localhost และอนุญาตสิทธิ์ในเบราว์เซอร์
        </p>
      </section>
      {pendingQueueCount > 0 && (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">
          มี {pendingQueueCount} รายการค้างส่ง ควรเชื่อมต่อเพื่อส่งข้อมูลให้สำเร็จก่อนออกจากระบบ
          รายการยังเก็บไว้บนอุปกรณ์สำหรับบัญชีนี้
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      )}
      <ActionButton
        isLoading={busy}
        loadingText="กำลังออกจากระบบ…"
        type="button"
        disabled={busy}
        onClick={logout}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white text-sm font-medium text-rose-700 disabled:opacity-50"
      >
        <LogOut size={18} />
        ออกจากระบบ
      </ActionButton>
    </div>
  );
}
