'use client';
import { ActionButton } from '@/components/ActionButton';
import { useApp } from '@/components/AppContext';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { DesktopSidebar } from './DesktopSidebar';
import { isActiveNavItem, visibleNavGroups } from './navigation';
import { useConsole } from './ConsoleContext';
import { isAdmin, ROLE_LABELS } from '@/lib/console-types';
export function ConsoleShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const c = useConsole();
  const { data } = useApp();
  const { user } = c;
  const admin = isAdmin(user);
  const province = user.role === 'PROVINCE_ADMIN';
  const groups = visibleNavGroups(user.role);
  const title =
    groups.flatMap((group) => group.items).find((item) => isActiveNavItem(path, item.href))?.label ??
    'Operations Console';
  const pendingProducts = province
    ? (data?.products.filter((product) => !product.isVerified).length ?? 0)
    : 0;
  const filters = (path.startsWith('/admin') && path !== '/admin/logs') || path.endsWith('/history');
  const year = c.period.slice(0, 4);
  const month = c.period.slice(5);
  return (
    <div className="desktop-console fixed inset-0 overflow-auto bg-[#f4f7f6] text-slate-800 lg:grid lg:grid-cols-[248px_1fr]">
      <DesktopSidebar
        homeHref={admin ? '/admin/dashboard' : '/operations/stock'}
        path={path}
        groups={groups}
        pendingProducts={pendingProducts}
      />
      <div className="min-w-0">
        <header className="bg-white border-b border-slate-200 px-5 lg:px-9 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] text-slate-400 mb-1">
              สระบุรีฟู้ดเซอร์พลัส / {path.startsWith('/admin') ? 'Back-Office' : 'ปฏิบัติงาน'} / {title}
            </p>
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs font-semibold">{user.fullName}</p>
              <p className="text-[10px] text-slate-500 mt-1">
                {ROLE_LABELS[user.role]} · {user.areaLabel}
              </p>
            </div>
            <ActionButton
              loadingText="กำลังออก…"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
              className="rounded-lg border border-slate-200 p-2.5 text-slate-500"
              action={async () => {
                const r = await fetch('/api/auth/logout', { method: 'POST' });
                if (r.ok) {
                  router.replace('/login');
                  router.refresh();
                }
              }}
            >
              <LogOut size={17} />
            </ActionButton>
          </div>
        </header>
        {filters && (
          <div className="px-5 lg:px-9 py-3 bg-white/70 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-500">ช่วงรายงาน</span>
            <label>
              ปี{' '}
              <select
                className="console-input ml-1"
                aria-label="ปีรายงาน"
                value={year}
                onChange={(e) => c.setPeriod(e.target.value + (month ? `-${month}` : ''))}
              >
                {Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() + 1 - i)).map((y) => (
                  <option key={y} value={y}>
                    {Number(y) + 543}
                  </option>
                ))}
              </select>
            </label>
            <label>
              เดือน{' '}
              <select
                aria-label="เดือนรายงาน"
                className="console-input ml-1"
                value={month}
                onChange={(e) => c.setPeriod(year + (e.target.value ? `-${e.target.value}` : ''))}
              >
                <option value="">ทั้งปี</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2026, Number(m) - 1, 1).toLocaleDateString('th-TH', { month: 'long' })}
                  </option>
                ))}
              </select>
            </label>
            <label>
              อำเภอ{' '}
              <select
                aria-label="อำเภอรายงาน"
                className="console-input ml-1"
                disabled={!province}
                value={c.district}
                onChange={(e) => c.setDistrict(e.target.value)}
              >
                {province && <option value="">ทั้งจังหวัด</option>}
                {c.meta?.districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name_th}
                  </option>
                ))}
              </select>
            </label>
            <span className="ml-auto text-[10px] text-slate-400">ข้อมูลตามสิทธิ์พื้นที่ของบัญชี</span>
          </div>
        )}
        <main className="p-5 lg:p-9 space-y-6 max-w-[1800px] mx-auto">
          {c.notice && (
            <div
              role="status"
              className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs flex justify-between gap-3"
            >
              {c.notice}
              <button onClick={() => c.setNotice('')} aria-label="ปิดข้อความ">
                ✕
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
