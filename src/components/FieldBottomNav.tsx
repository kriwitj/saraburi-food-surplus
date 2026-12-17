'use client';

import { NavigationProgress } from '@/components/ActionButton';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Barcode, History, HandHeart, Home, Settings } from 'lucide-react';

export function FieldBottomNav({ stockCount = 0 }: { stockCount?: number }) {
  const pathname = usePathname();
  const items = [
    { href: '/field', label: 'สต็อกของฉัน', icon: Home, active: pathname === '/field' },
    {
      href: '/field/receive',
      label: 'สแกนรับเข้า',
      icon: Barcode,
      active: pathname.startsWith('/field/receive'),
    },
    {
      href: '/field/deliver',
      label: 'ส่งมอบ',
      icon: HandHeart,
      active: pathname.startsWith('/field/deliver') || pathname.startsWith('/field/transfer'),
      badge: stockCount,
    },
    {
      href: '/field/history',
      label: 'ประวัติ',
      icon: History,
      active: pathname.startsWith('/field/history'),
    },
    {
      href: '/field/settings',
      label: 'ตั้งค่า',
      icon: Settings,
      active: pathname.startsWith('/field/settings') || pathname === '/install',
    },
  ];
  return (
    <nav
      aria-label="เมนูปฏิบัติงาน"
      className="mobile-app-nav bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-5 gap-1 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] z-30"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-label={item.icon === History ? 'ประวัติการทำรายการ' : undefined}
          aria-current={item.active ? 'page' : undefined}
          className={`relative flex min-h-11 flex-col items-center justify-center rounded-xl py-1.5 transition ${item.active ? 'text-emerald-700 bg-emerald-50 font-semibold' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          {!!item.badge && item.badge > 0 && (
            <span className="absolute top-1 right-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F58220] px-1 text-[10px] font-bold text-white">
              {item.badge}
            </span>
          )}
          <item.icon className="mb-0.5 h-5 w-5" />
          <span className="text-[10px]">{item.label}</span>
          <NavigationProgress />
        </Link>
      ))}
    </nav>
  );
}
