'use client';
import { ActionButton } from '@/components/ActionButton';
import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const criteria = [
  'สภาพอาหารปกติและบรรจุภัณฑ์สมบูรณ์',
  'ยังไม่หมดอายุและไม่เกินวันที่ควรบริโภคก่อนตามฉลาก',
  'จัดเก็บอาหารในสภาพและอุณหภูมิที่เหมาะสม',
  'ห้ามส่งต่ออาหารที่ไม่ผ่านเกณฑ์หรือหมดอายุ',
];
export type QualityChecks = {
  checkPackaging: boolean;
  checkExpiry: boolean;
  checkStorage: boolean;
  qualityAcknowledged: boolean;
};

interface Props {
  count: number;
  pieces: number;
  grams: number;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (checks: QualityChecks) => void;
}

export function QualityModal({ count, pieces, grams, busy, error, onClose, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [returning, setReturning] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="quality-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm max-h-[85dvh] overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 text-slate-800 shadow-2xl backdrop:bg-slate-950/60"
    >
      <h2 id="quality-title" className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="text-emerald-700" />
        ยืนยันคุณภาพอาหาร
      </h2>
      <p className="my-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
        {count} รายการ · {pieces} ชิ้น · {grams.toLocaleString('th-TH')} กรัม
      </p>
      <ol className="space-y-3 text-sm leading-relaxed">
        {criteria.map((text, i) => (
          <li key={text} className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-800"
            >
              {i + 1}
            </span>
            <span className={i === 3 ? 'font-medium text-rose-700' : undefined}>{text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
        {returning
          ? 'สินค้าทั้งหมดจะถูกส่งคืนโดยไม่เพิ่มสต็อก'
          : 'การกดยืนยันหมายถึงคุณตรวจสินค้าแล้วว่าผ่านเกณฑ์และรับทราบข้อห้ามข้างต้น'}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      )}
      <ActionButton
        isLoading={busy}
        loadingText={returning ? 'กำลังส่งคืน…' : 'กำลังรับเข้า…'}
        type="button"
        disabled={busy}
        onClick={() =>
          onConfirm({
            checkPackaging: !returning,
            checkExpiry: !returning,
            checkStorage: !returning,
            qualityAcknowledged: true,
          })
        }
        className={
          'mt-3 w-full rounded-xl p-3 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500 ' +
          (returning ? 'bg-rose-700' : 'bg-emerald-700')
        }
      >
        {returning ? 'ยืนยันส่งคืนทั้งหมด' : 'ยืนยันและรับเข้า'}
      </ActionButton>
      <button
        type="button"
        disabled={busy}
        className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm"
        onClick={onClose}
      >
        กลับไปแก้ไข
      </button>
      <button
        type="button"
        disabled={busy}
        aria-pressed={returning}
        className="mt-1 min-h-11 w-full text-xs text-rose-700 underline"
        onClick={() => setReturning(!returning)}
      >
        {returning ? 'ยกเลิกการส่งคืน' : 'ไม่ผ่านเกณฑ์ · ส่งคืนทั้งหมด'}
      </button>
    </dialog>
  );
}
