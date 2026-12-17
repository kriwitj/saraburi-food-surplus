'use client';

import Link from 'next/link';
import { Smartphone, Sprout } from 'lucide-react';
import { NavigationProgress } from '@/components/ActionButton';
import { isActiveNavItem, type visibleNavGroups } from './navigation';

interface Props {
  homeHref: string;
  path: string;
  groups: ReturnType<typeof visibleNavGroups>;
  pendingProducts: number;
}

export function DesktopSidebar({ homeHref, path, groups, pendingProducts }: Props) {
  return (
    <aside className="flex flex-col bg-[#073d32] text-emerald-50 lg:sticky lg:top-0 lg:h-dvh lg:min-h-0">
      <Link href={homeHref} className="flex shrink-0 items-center gap-3 border-b border-white/10 px-5 py-4">
        <span className="rounded-xl bg-emerald-400/15 p-2.5">
          <Sprout className="text-emerald-300" aria-hidden />
        </span>
        <span className="font-semibold">
          Saraburi<span className="mt-1 block text-xs text-emerald-200/80">FOOD SURPLUS</span>
        </span>
      </Link>
      <nav
        aria-label="เมนู Desktop"
        className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-3 py-3 lg:flex-col lg:gap-0 lg:overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain"
      >
        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`desktop-nav-${group.id}`}
            className="shrink-0 border-white/10 px-2 first:pl-0 not-first:border-l lg:px-0 lg:py-3 lg:first:pt-0 lg:last:pb-0 lg:not-first:border-t lg:not-first:border-l-0"
          >
            <h2
              id={`desktop-nav-${group.id}`}
              className="mb-1 px-3 text-[11px] font-semibold text-emerald-100/75"
            >
              {group.label}
            </h2>
            <ul className="flex gap-1 lg:flex-col">
              {group.items.map((item) => {
                const active = isActiveNavItem(path, item.href);
                const badge = item.badge === 'pendingProducts' ? pendingProducts : 0;
                return (
                  <li key={item.href} className="min-w-0">
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-9 items-center gap-2 rounded-lg border-l-2 px-2.5 py-2 text-xs transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-300 ${
                        active
                          ? 'border-emerald-300 bg-emerald-500/20 font-semibold text-emerald-50'
                          : 'border-transparent text-emerald-50/85 hover:bg-white/10'
                      }`}
                    >
                      <item.icon size={16} aria-hidden className="shrink-0" />
                      <span className="min-w-0 flex-1">{item.label}</span>
                      {badge > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 tabular-nums">
                          <span className="sr-only">รอตรวจสอบ </span>
                          {badge.toLocaleString('th-TH')}
                          <span className="sr-only"> รายการ</span>
                        </span>
                      )}
                      <NavigationProgress />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/10 px-5 py-3">
        <Link
          href="/field"
          className="flex min-h-8 items-center gap-2 rounded text-xs font-medium text-emerald-100 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-300"
        >
          <Smartphone size={16} aria-hidden />
          เปิดหน้ามือถือ
          <NavigationProgress />
        </Link>
        <p className="mt-2 text-[10px] text-emerald-100/65">Saraburi Sandbox · Low Carbon City</p>
      </div>
    </aside>
  );
}
