'use client';
import { ProductImage } from '@/components/ProductImage';

import { useEffect } from 'react';
import Link from 'next/link';
import { CalendarDays, Users, House, ChevronRight, PackageOpen, ShoppingBasket, Store } from 'lucide-react';
import { useApp } from '@/components/AppContext';
import { getCategoryByCode } from '@/lib/types';

export default function HomePage() {
  const { data, refresh } = useApp();
  const today = data?.today;
  useEffect(() => {
    if (!today) return;
    const midnight = Date.parse(today.day + 'T00:00:00+07:00') + 86400000;
    const reload = () => void refresh();
    const timer = window.setTimeout(reload, Math.max(1000, midnight - Date.now() + 500));
    window.addEventListener('focus', reload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', reload);
    };
  }, [today, refresh]);
  const myStock = data?.myStock ?? [];

  let totalPieces = 0;
  let totalGrams = 0;
  for (const item of myStock) {
    totalPieces += item.quantityPcs;
    totalGrams += item.totalWeightGrams;
  }

  const totalKg = (totalGrams / 1000).toFixed(2);

  return (
    <div className="space-y-4">
      {/* My Stock Hero Card */}
      <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-emerald-900 text-white rounded-3xl p-4 shadow-lg border border-emerald-700/50 relative overflow-hidden">
        <div className="absolute -right-6 -top-6 w-28 h-28 bg-emerald-500/10 rounded-full blur-xl" />
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
            <PackageOpen className="w-4 h-4" /> คลังสินค้าในมือฉันตอนนี้ (My Stock)
          </span>
          <span className="text-[10px] bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded-full border border-emerald-400/30">
            พร้อมส่งมอบ
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center bg-white/10 backdrop-blur-xs rounded-2xl p-3 border border-white/10">
          <div>
            <div className="text-2xl font-bold text-white">{totalPieces.toLocaleString('th-TH')}</div>
            <div className="text-[11px] text-emerald-200">จำนวนชิ้นรวม</div>
          </div>
          <div className="border-l border-white/15">
            <div className="text-2xl font-bold text-[#F58220]">{totalKg}</div>
            <div className="text-[11px] text-emerald-200">น้ำหนัก (กก.)</div>
          </div>
        </div>
        <div className="mt-2 text-right text-[11px] text-emerald-300/90">
          น้ำหนักละเอียด: <b>{totalGrams.toLocaleString('th-TH')} กรัม</b>
        </div>
      </div>

      {today && (
        <section
          aria-labelledby="today-title"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="today-title" className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <CalendarDays size={16} className="text-emerald-700" />
              สรุปวันนี้
            </h2>
            <Link href="/field/history" className="flex items-center gap-1 text-xs text-emerald-800">
              {new Date(today.day).toLocaleDateString('th-TH', {
                timeZone: 'Asia/Bangkok',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
              <ChevronRight size={14} />
            </Link>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-1.5 text-center">
            {[
              {
                label: 'รับเข้า',
                value: today.pickedUp + today.transferredIn,
                color: 'bg-emerald-50 text-emerald-800',
              },
              { label: 'ส่งมอบ', value: today.delivered, color: 'bg-sky-50 text-sky-800' },
              { label: 'โอนออก', value: today.transferredOut, color: 'bg-orange-50 text-orange-800' },
            ].map(({ label, value, color }) => (
              <div key={label} className={'rounded-xl py-2 ' + color}>
                <dt className="text-xs">{label}</dt>
                <dd className="text-lg font-bold tabular-nums">
                  {value.toLocaleString('th-TH')} <span className="text-[10px] font-normal">ชิ้น</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-slate-500">
            รับจากร้าน {today.pickedUp.toLocaleString('th-TH')} ชิ้น · รับโอน{' '}
            {today.transferredIn.toLocaleString('th-TH')} ชิ้น
          </p>
          <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
            <span className="flex items-center gap-1.5">
              <Users size={16} className="text-emerald-700" />
              ผู้รับ <b>{today.people.toLocaleString('th-TH')}</b> คน
            </span>
            <span className="flex items-center gap-1.5">
              <House size={16} className="text-emerald-700" />
              <b>{today.households.toLocaleString('th-TH')}</b> ครัวเรือน
            </span>
          </div>
        </section>
      )}

      {/* Current Items List in My Stock */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200/80">
        <h2 className="font-bold text-sm text-slate-800 mb-3 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <ShoppingBasket className="w-4 h-4 text-[#F58220]" /> รายการสินค้าคงค้างในสต็อก
          </span>
          <span className="text-xs font-normal text-slate-500">{myStock.length} รายการ</span>
        </h2>

        {myStock.length === 0 ? (
          <div className="text-center py-6 text-slate-400">
            <PackageOpen className="w-9 h-9 mx-auto mb-2 opacity-40" />
            <p className="text-xs">ไม่มีสินค้าคงค้างในมือ (ส่งมอบครบแล้ว)</p>
            <Link
              href="/field/receive"
              className="mt-2 inline-block text-xs text-emerald-600 font-semibold underline"
            >
              + กดรับของจาก 7-Eleven
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {myStock.map((item) => {
              const cat = getCategoryByCode(item.categoryCode);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between"
                >
                  <ProductImage imageId={item.imageId} name={item.productName} />
                  <div className="min-w-0 flex-1 px-2">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${cat.colorClass}`}
                      >
                        {cat.short}
                      </span>
                      <span className="text-[10px] text-slate-400 font-sarabun">
                        #{item.barcode.slice(-4)}
                      </span>
                    </div>
                    <div className="font-semibold text-xs text-slate-800 truncate">{item.productName}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate flex items-center gap-1">
                      <Store className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{item.branchName}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-emerald-700">{item.quantityPcs} ชิ้น</div>
                    <div className="text-[11px] font-medium text-slate-600">
                      {item.totalWeightGrams.toLocaleString('th-TH')} กรัม
                    </div>
                    <div className="flex gap-2 text-xs text-emerald-800 font-medium">
                      {data?.activeUser.role !== 'RECEIVER' && (
                        <Link className="py-2 underline" href={'/field/deliver?item=' + item.id}>
                          ส่งมอบ
                        </Link>
                      )}
                      {data?.activeUser.role !== 'SENDER' && (
                        <Link className="py-2 underline" href={'/field/transfer?item=' + item.id}>
                          โอนต่อ
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
