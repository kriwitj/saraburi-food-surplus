'use client';

import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { FieldBottomNav } from './FieldBottomNav';
import { Sprout, WifiOff, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';
import { useApp } from './AppContext';
import { useFieldViewport } from './useFieldViewport';

export function MobileShell({ children }: { children: React.ReactNode }) {
  useFieldViewport();
  const path = usePathname();
  const flow = ['/field/receive', '/field/deliver', '/field/transfer'].includes(path);
  const { data, loading, toasts, pendingQueueCount, isOnline, retryQueue, refresh } = useApp();

  const activeUser = data?.activeUser;
  const stockCounts = data?.stockCounts ?? {};
  const myStockCount = activeUser ? (stockCounts[activeUser.id] ?? 0) : 0;

  return (
    <>
      {!flow && (
        <Link
          href={
            activeUser?.role === 'PROVINCE_ADMIN' || activeUser?.role === 'DISTRICT_ADMIN'
              ? '/admin/dashboard'
              : '/operations/stock'
          }
          className="field-desktop-link hidden lg:block shrink-0 mb-3 rounded-xl bg-emerald-800 px-5 py-2 text-sm text-white"
        >
          เปิด Desktop Console →
        </Link>
      )}
      {/* Mobile App Container */}
      <div className="mobile-app-shell bg-slate-50 flex flex-col overflow-hidden relative">
        {/* App Header */}
        {!flow && (
          <header className="mobile-app-header bg-gradient-to-r from-[#008060] via-[#059669] to-[#047857] text-white px-4 py-3 shadow-md shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 bg-white rounded-xl flex flex-col items-center justify-center shadow-inner border-b-4 border-[#F58220]">
                  <span className="text-[9px] font-bold text-[#008060] leading-none">CPALL</span>
                  <Sprout className="w-4 h-4 text-[#F58220] mt-0.5" />
                </div>
                <div>
                  <h1 className="font-bold text-base tracking-tight leading-tight">Saraburi Food Surplus</h1>
                  <p className="text-[11px] text-emerald-100 leading-tight">
                    สระบุรีฟู้ดเซอร์พลัส • Low Carbon City
                  </p>
                </div>
              </div>
              <span className="inline-block bg-white/20 backdrop-blur-sm text-white text-[10px] px-2 py-0.5 rounded-full border border-white/30">
                13 อำเภอ • {data?.branches.length ?? 0} สาขา
              </span>
            </div>

            {(!isOnline || pendingQueueCount > 0) && (
              <div className="mt-2 bg-amber-500/25 border border-amber-300/40 rounded-lg px-2.5 py-1 flex items-center justify-between text-[11px] text-amber-100">
                <span className="flex items-center gap-1.5">
                  <WifiOff className="w-3.5 h-3.5" />
                  {!isOnline ? 'โหมดออฟไลน์ (กำลังเก็บ Draft)' : 'กำลังรอซิงค์ข้อมูล'}
                </span>
                {pendingQueueCount > 0 && (
                  <ActionButton
                    action={retryQueue}
                    loadingText="กำลังส่งซ้ำ…"
                    disabled={!isOnline}
                    className="font-bold underline"
                  >
                    {pendingQueueCount} ค้างส่ง · ลองส่งอีกครั้ง
                  </ActionButton>
                )}
              </div>
            )}
          </header>
        )}

        {/* Toast Notifications */}
        <div className="absolute top-36 left-4 right-4 z-50 pointer-events-none flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`${
                t.type === 'success'
                  ? 'bg-emerald-800 border-emerald-500'
                  : t.type === 'warning'
                    ? 'bg-amber-700 border-amber-400'
                    : 'bg-rose-700 border-rose-400'
              } text-white px-4 py-3 rounded-2xl shadow-xl border-l-4 flex items-center gap-3 text-xs font-medium`}
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : t.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              )}
              <span>{t.message}</span>
            </div>
          ))}
        </div>

        {/* Main Scrollable Area */}
        <main
          className={
            flow
              ? 'min-h-0 flex-1 overflow-hidden'
              : 'min-h-0 flex-1 overflow-y-auto overscroll-contain mobile-scroll p-4 space-y-4'
          }
        >
          {loading && (
            <ListSkeleton
              variant={
                path === '/field'
                  ? 'stock'
                  : path === '/field/history'
                    ? 'history'
                    : path === '/field/receive'
                      ? 'branch'
                      : 'items'
              }
            />
          )}
          {!loading && !data && (
            <ActionButton
              className="rounded-xl bg-emerald-700 p-3 text-white"
              action={refresh}
              loadingText="กำลังโหลด…"
            >
              ลองโหลดข้อมูลอีกครั้ง
            </ActionButton>
          )}
          <div hidden={loading || !data} className={flow ? 'h-full' : undefined}>
            {children}
          </div>
        </main>

        {/* Bottom Navigation Bar */}
        {!flow && <FieldBottomNav stockCount={myStockCount} />}
      </div>
    </>
  );
}
