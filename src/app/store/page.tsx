'use client';
import { ActionButton } from '@/components/ActionButton';
import { CircleCheck, Clock3, CalendarX2, PackageCheck, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useApp, type Shop } from '@/components/AppContext';
import { card, primary } from '@/components/StoreShell';

const statusBadges = {
  READY_FOR_PICKUP: { label: 'รอเจ้าหน้าที่เข้ารับ', icon: Clock3, style: 'bg-amber-100 text-amber-950' },
  PICKED_UP: { label: 'รับสินค้าแล้ว', icon: CircleCheck, style: 'bg-emerald-100 text-emerald-950' },
  PICKED_UP_WITH_RETURNS: { label: 'รับแล้ว มีสินค้าคืน', icon: PackageCheck, style: 'bg-sky-100 text-sky-950' },
  RETURNED_REJECTED: { label: 'ส่งคืนทั้งหมด', icon: RotateCcw, style: 'bg-rose-100 text-rose-950' },
  PAST_PICKUP_DAY: { label: 'พ้นวันรับ', icon: CalendarX2, style: 'bg-slate-200 text-slate-800' },
};

function DeclarationStatus({ entry }: { entry: Shop['history'][number] }) {
  let status: keyof typeof statusBadges = entry.status;
  if (entry.status === 'READY_FOR_PICKUP' && !entry.today) status = 'PAST_PICKUP_DAY';
  if (entry.status === 'PICKED_UP' && (entry.rejected ?? 0) > 0) status = 'PICKED_UP_WITH_RETURNS';
  const { label, icon: Icon, style } = statusBadges[status];

  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${style}`}>
      <Icon size={14} className="shrink-0" aria-hidden />
      {label}
    </span>
  );
}
export default function StoreHome() {
  const { data, refresh } = useApp();
  const history = data!.shop!.history;
  const today = history.filter((h) => h.today);
  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 to-emerald-900 text-white p-5 shadow-md space-y-2">
        <h2 className="text-emerald-200">อาหารส่วนเกินวันนี้</h2>
        {today.length ? (
          <>
            <p className="text-3xl font-bold">
              {today.reduce((sum, entry) => sum + entry.total_pcs, 0)} ชิ้น
            </p>
            <p>
              แจ้ง {today.length} รอบ · รอรับ{' '}
              {today.filter((entry) => entry.status === 'READY_FOR_PICKUP').length} รอบ
            </p>
          </>
        ) : (
          <p className="text-lg font-semibold">วันนี้ยังไม่ได้แจ้งข้อมูลอาหาร</p>
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <Link href="/store/declare" className={primary}>
          {today.length ? '+ แจ้งอาหารเพิ่มเติม' : '+ แจ้งอาหารส่วนเกิน'}
        </Link>
        <ActionButton
          action={refresh}
          loadingText="กำลังตรวจสอบ…"
          className="rounded-xl border bg-white px-3 py-2"
        >
          ตรวจสอบสถานะล่าสุด
        </ActionButton>
      </div>
      <section className={card}>
        <h2 className="font-semibold">ประวัติการแจ้งล่าสุด</h2>
        {!history.length && <p className="text-slate-500">ยังไม่มีรายการ</p>}
        {history.map((h) => (
          <div key={h.id} className="border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <b>
                {h.total_pcs} ชิ้น · {h.mode === 'SUMMARY' ? 'ยอดรวม' : 'แยกสินค้า'}
              </b>
              <DeclarationStatus entry={h} />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {h.stamp} · {h.staff_name}
              {h.rejected ? ' · คืน ' + h.rejected + ' ชิ้น' : ''}
            </p>
            {!!h.items.length && (
              <ul className="mt-2 space-y-1 text-sm">
                {h.items.map((item) => (
                  <li key={item.productId}>
                    {item.name} · {item.quantityPcs} ชิ้น
                  </li>
                ))}
              </ul>
            )}
            {h.status === 'READY_FOR_PICKUP' ? (
              <Link
                className="mt-2 inline-block text-sm font-semibold text-emerald-800 underline"
                href={'/store/declare?edit=' + h.id}
              >
                แก้ไขใบแจ้ง
              </Link>
            ) : (
              <p className="mt-2 text-xs text-slate-600">ถูกนำไปดำเนินการแล้ว</p>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
