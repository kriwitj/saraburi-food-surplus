'use client';
import { ActionButton, NavigationProgress } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Store, ClipboardPlus, Contact, LogOut } from 'lucide-react';
import { useFieldViewport } from './useFieldViewport';
import { useApp } from './AppContext';
import { useState, useEffect } from 'react';

export const card = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3';
export const primary =
  'block w-full rounded-xl bg-emerald-700 text-white font-semibold text-center p-3 disabled:opacity-50';
export const input = 'block mt-1 w-full rounded-xl border border-slate-300 p-2.5 bg-white';
const links = [
  ['/store', 'หน้าร้าน', Store],
  ['/store/declare', 'แจ้งอาหาร', ClipboardPlus],
  ['/store/profile', 'จัดการร้าน', Contact],
] as const;

export function StoreShell({ children }: { children: React.ReactNode }) {
  useFieldViewport();
  const path = usePathname();
  const declaring = path === '/store/declare';
  const { data, loading, toasts, refresh, showToast } = useApp();
  const shop = data?.shop;
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);
  async function logout() {
    try {
      if (!(await fetch('/api/auth/logout', { method: 'POST' })).ok) throw Error();
      window.location.replace('/login');
    } catch {
      showToast('ออกจากระบบไม่สำเร็จ', 'error');
    }
  }
  return (
    <div className="field-workspace flex items-center justify-center bg-emerald-50">
      <div className="mobile-app-shell flex flex-col relative overflow-hidden bg-slate-50 text-sm">
        {!declaring && (
          <header className="mobile-app-header shrink-0 flex items-center justify-between gap-2 bg-emerald-800 text-white px-4 py-3">
            <div>
              <p className="text-xs text-emerald-100">7-Eleven · รหัส {shop?.branch_code}</p>
              <h1 className="font-bold text-lg">{shop?.branch_name}</h1>
            </div>
            <ActionButton action={logout} loadingText="กำลังออก…" className="shrink-0 p-2 text-xs">
              <LogOut className="mx-auto mb-1" size={17} />
              ออกจากระบบ
            </ActionButton>
          </header>
        )}
        {!declaring && (
          <div className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-30 space-y-2">
            {toasts.map((t) => (
              <p
                key={t.id}
                role={t.type === 'error' ? 'alert' : 'status'}
                className={
                  'rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-md ' +
                  (t.type === 'error' ? 'bg-rose-800' : 'bg-emerald-900')
                }
              >
                {t.message}
              </p>
            ))}
          </div>
        )}
        <main
          className={
            declaring && shop
              ? 'flex-1 min-h-0 overflow-hidden'
              : 'mobile-scroll overflow-y-auto flex-1 min-h-0 p-4'
          }
          key={path}
        >
          {shop ? (
            children
          ) : loading ? (
            <ListSkeleton variant="store" label="กำลังโหลดข้อมูลร้าน…" />
          ) : (
            <ActionButton action={refresh} loadingText="กำลังโหลด…" className={primary}>
              ลองโหลดอีกครั้ง
            </ActionButton>
          )}
        </main>
        {!declaring && (
          <nav className="mobile-app-nav grid grid-cols-3 shrink-0 border-t border-slate-200 bg-white p-2">
            {links.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? 'page' : undefined}
                className="text-center rounded-xl p-2 text-xs text-slate-500 aria-[current=page]:bg-emerald-50 aria-[current=page]:text-emerald-800"
              >
                <Icon size={20} className="mx-auto mb-1" />
                {label}
                <NavigationProgress />
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

export function useStoreSave() {
  const { data, refresh, showToast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(body: object, successMessage = 'บันทึกข้อมูลแล้ว') {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': data!.activeUser.id },
        body: JSON.stringify(body),
      });
      const json = await r.json();
      if (!r.ok) {
        setError(json.error);
        return false;
      }
      await refresh();
      showToast(successMessage);
      return true;
    } catch {
      setError('เชื่อมต่อไม่ได้ กรุณาตรวจสอบข้อมูลก่อนลองอีกครั้ง');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy, error };
}
