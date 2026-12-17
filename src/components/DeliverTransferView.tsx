'use client';
import { ActionButton } from '@/components/ActionButton';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { HandHeart, Users, Minus, Plus } from 'lucide-react';
import { clientId } from '@/lib/client-id.mjs';
import { FieldFlow } from './FieldFlow';
import { PhotoUpload } from './PhotoUpload';
import { ProductImage } from './ProductImage';
import { useApp } from './AppContext';

type Mode = 'deliver' | 'transfer';
type Line = { stockItemId: string; quantityPcs: number; name: string; branch: string };
const panel = 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs';
const input =
  'mt-2 block w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base font-normal';
const control =
  'grid size-11 place-items-center rounded-xl disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed';
function validCount(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 10000;
}

function CountField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="min-w-0 text-sm font-semibold">
      {label}
      <input
        type="text"
        inputMode="numeric"
        required
        pattern="[0-9]+"
        aria-invalid={!validCount(value)}
        className={input + ' text-center tabular-nums aria-invalid:border-rose-500'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function ItemList({ lines }: { lines: Line[] }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {lines.map((line) => (
        <li key={line.stockItemId} className="flex justify-between gap-2 py-2">
          <div className="min-w-0 break-words">
            {line.name}
            <p className="text-xs text-slate-500">{line.branch}</p>
          </div>
          <b className="shrink-0">{line.quantityPcs} ชิ้น</b>
        </li>
      ))}
    </ul>
  );
}

function SummaryDialog({
  children,
  busy,
  loadingText,
  onClose,
  onConfirm,
  error,
}: {
  children: React.ReactNode;
  busy: boolean;
  loadingText: string;
  onClose: () => void;
  onConfirm: () => void;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="delivery-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[92%] max-w-md rounded-3xl p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/60"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <h2 id="delivery-title" className="px-5 pt-5 pb-3 font-bold text-emerald-900">
          ตรวจสอบข้อมูลก่อนส่ง
        </h2>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-5 pb-3">{children}</div>
        {error && (
          <p role="alert" className="px-5 text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-4 text-sm font-semibold">
          <button
            type="button"
            className="min-h-12 rounded-xl border border-slate-300 disabled:opacity-50"
            disabled={busy}
            onClick={onClose}
          >
            กลับไปแก้ไข
          </button>
          <ActionButton
            isLoading={busy}
            loadingText={loadingText}
            type="button"
            className="min-h-12 rounded-xl bg-emerald-700 px-1 text-white disabled:opacity-50"
            disabled={busy || !!error}
            onClick={onConfirm}
          >
            ยืนยันส่งข้อมูล
          </ActionButton>
        </div>
      </div>
    </dialog>
  );
}

export function DeliverTransferView({ defaultMode = 'deliver' }: { defaultMode?: Mode }) {
  const selected = useSearchParams().get('item');
  const { data } = useApp();
  return (
    <StockForm
      key={[data?.activeUser.id, defaultMode, selected].join(':')}
      selected={selected}
      defaultMode={defaultMode}
    />
  );
}

function StockForm({ selected, defaultMode }: { selected: string | null; defaultMode: Mode }) {
  const router = useRouter();
  const { data, submitWithQueue, showToast } = useApp();
  const user = data?.activeUser;
  const stock = [...(data?.myStock ?? [])].sort(
    (a, b) => Number(b.id === selected) - Number(a.id === selected),
  );
  const couriers = (data?.users ?? []).filter(
    (u) => u.id !== user?.id && ['SENDER', 'BOTH', 'DISTRICT_ADMIN'].includes(u.role),
  );
  const communities = data?.communities ?? [];
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [qty, setQty] = useState<Record<string, number>>({});
  const initialMode = defaultMode === 'transfer' ? 'transfer' : null;
  const [choice, setChoice] = useState<Mode | null>(initialMode);
  const mode = user?.role === 'RECEIVER' ? 'transfer' : user?.role === 'SENDER' ? 'deliver' : choice;
  const [targetId, setTargetId] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [people, setPeople] = useState('1');
  const [households, setHouseholds] = useState('1');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [review, setReview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const retry = useRef<{ signature: string; key: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.closest('.mobile-scroll')?.scrollTo(0, 0);
  }, [step]);
  const target = couriers.find((u) => u.id === targetId);
  const community = communities.find((c) => c.id === communityId);
  const delivering = mode === 'deliver';
  const lines: Line[] = [];
  let pieces = 0,
    grams = 0;
  for (const item of stock) {
    const n = qty[item.id] ?? 0;
    if (n > 0) {
      lines.push({ stockItemId: item.id, quantityPcs: n, name: item.productName, branch: item.branchName });
      pieces += n;
      grams += n * item.weightPerUnitGrams;
    }
  }
  const stale = Object.entries(qty).some(
    ([id, n]) => n > 0 && !stock.some((i) => i.id === id && n <= i.quantityPcs),
  );
  function adjust(id: string, max: number, delta: number) {
    setQty((prev) => ({ ...prev, [id]: Math.max(0, Math.min(max, (prev[id] ?? 0) + delta)) }));
  }
  function validate() {
    if (stale) return 'ยอดสต็อกเปลี่ยน กรุณาเลือกจำนวนใหม่';
    if (!pieces) return 'เลือกสินค้าอย่างน้อย 1 ชิ้น';
    if (step === 1) return;
    if (!mode) return 'เลือกปลายทาง';
    if (!delivering) return target ? undefined : 'เลือกผู้รับช่วงต่อ';
    if (step === 2) return;
    if (!community) return 'เลือกชุมชนที่ส่งมอบ';
    if (!validCount(people) || !validCount(households))
      return 'จำนวนคนและครัวเรือนต้องเป็นจำนวนเต็ม 1–10,000';
    if (!photoUrl || uploading) return 'แนบรูปหลักฐานการส่งมอบ';
  }
  const hint = validate();
  const items = lines.map(({ stockItemId, quantityPcs }) => ({ stockItemId, quantityPcs }));
  const payload = delivering
    ? {
        communityId,
        communityName: community?.fullLabel,
        vulnerablePeople: Number(people),
        households: Number(households),
        photoUrl,
        items,
      }
    : { toUserId: targetId, items };
  const signature = JSON.stringify(payload);
  function leave(path: string) {
    setReview(null);
    setStep(1);
    setQty({});
    setChoice(initialMode);
    setTargetId('');
    setCommunityId('');
    setPeople('1');
    setHouseholds('1');
    setPhotoUrl('');
    retry.current = null;
    router.replace(path);
  }
  function next() {
    if (hint || uploading || submitting) return;
    if (step < 3) setStep(step === 1 ? 2 : 3);
    else {
      setError('');
      setReview(signature);
    }
  }
  async function confirm() {
    if (pending.current || step !== 3 || hint || uploading || review !== signature) return;
    pending.current = true;
    setSubmitting(true);
    try {
      if (retry.current?.signature !== signature) retry.current = { signature, key: clientId() };
      const result = await submitWithQueue(
        delivering ? '/api/deliveries' : '/api/stock/transfer',
        { ...payload, idempotencyKey: retry.current.key },
        delivering ? 'ส่งมอบ' : 'โอนต่อให้คนส่ง',
      );
      if (!result.ok) {
        setError(result.error || 'ส่งข้อมูลไม่สำเร็จ กรุณาตรวจสอบอีกครั้ง');
        return;
      }
      if (result.queued) showToast('บันทึกลงคิวแล้ว รอเชื่อมต่อเพื่อยืนยันกับระบบ', 'warning');
      else showToast((delivering ? 'ส่งมอบ' : 'โอน') + 'สำเร็จ ' + pieces + ' ชิ้น', 'success');
      leave(delivering && !result.queued ? '/field/history' : '/field');
    } catch {
      setError('ส่งข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  const totals = (
    <div
      className="flex flex-wrap justify-between gap-1 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-semibold text-white"
      aria-live="polite"
    >
      <span>เลือก {pieces} ชิ้น</span>
      <span>{grams.toLocaleString('th-TH')} กรัม</span>
    </div>
  );
  const recipient = (
    <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
      {delivering ? (
        <>
          <b>กลุ่มเปราะบาง</b>
          <p>{community?.fullLabel}</p>
          <p>
            {Number(people)} คน · {Number(households)} ครัวเรือน
          </p>
        </>
      ) : (
        <>
          <b>โอนต่อให้คนส่ง</b>
          <p>{target?.fullName}</p>
          <p>
            {target?.roleLabel} · {target?.areaLabel}
          </p>
        </>
      )}
    </div>
  );
  const steps = ['เลือกสินค้า', 'เลือกปลายทาง', 'ตรวจสอบและส่ง'] as const;
  return (
    <FieldFlow
      title={steps[step - 1]}
      step={step}
      steps={steps}
      busy={uploading || submitting}
      onBack={() => (step === 1 ? leave('/field') : setStep(step === 3 ? 2 : 1))}
      action={{
        loadingText: uploading ? 'กำลังอัปโหลดรูป…' : delivering ? 'กำลังส่งมอบ…' : 'กำลังโอนสต็อก…',
        label: step < 3 ? 'ถัดไป' : delivering ? 'ยืนยันส่งมอบ' : 'ยืนยันโอนสินค้า',
        disabled: !!hint || review !== null,
        hint,
        onAction: next,
      }}
    >
      <h2 ref={heading} className="font-bold text-slate-800">
        {step === 1
          ? 'เลือกจำนวนสินค้า'
          : step === 2
            ? 'เลือกส่งมอบให้ใคร'
            : delivering
              ? 'รายละเอียดและรูปส่งมอบ'
              : 'รายละเอียดการโอน'}
      </h2>
      {totals}
      {step === 1 && (
        <>
          {stale && (
            <button
              type="button"
              className="text-sm font-semibold text-rose-700 underline"
              onClick={() => setQty({})}
            >
              ล้างจำนวนที่เลือก
            </button>
          )}
          {!stock.length && (
            <div className={panel + ' text-center text-sm'}>
              <p>ไม่มีสินค้าในสต็อกของคุณ</p>
              {user?.role !== 'SENDER' && (
                <Link href="/field/receive" className="block text-emerald-700 underline">
                  ไปหน้าสแกนรับของ
                </Link>
              )}
            </div>
          )}
          {stock.map((item) => {
            const n = qty[item.id] ?? 0;
            return (
              <article key={item.id} className={panel + (n ? ' border-emerald-400' : '')}>
                <div className="flex items-center gap-3">
                  <ProductImage imageId={item.imageId} name={item.productName} />
                  <div className="min-w-0 break-words">
                    <h3 className="text-sm font-bold">{item.productName}</h3>
                    <p className="text-xs text-slate-500">
                      {item.branchName} · {item.weightPerUnitGrams} กรัม/ชิ้น
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-sm text-emerald-800">มี {item.quantityPcs} ชิ้น</b>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label={'ลด ' + item.productName}
                      className={control + ' bg-emerald-50 text-emerald-800'}
                      disabled={n <= 0}
                      onClick={() => adjust(item.id, item.quantityPcs, -1)}
                    >
                      <Minus size={18} />
                    </button>
                    <output className="min-w-12 text-center font-bold tabular-nums">{n}</output>
                    <button
                      type="button"
                      aria-label={'เพิ่ม ' + item.productName}
                      className={control + ' bg-emerald-700 text-white'}
                      disabled={n >= item.quantityPcs}
                      onClick={() => adjust(item.id, item.quantityPcs, 1)}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </>
      )}
      {step === 2 && (
        <div className={panel}>
          {(['deliver', 'transfer'] as const).map((m) => {
            if (
              (m === 'deliver' && user?.role === 'RECEIVER') ||
              (m === 'transfer' && user?.role === 'SENDER')
            )
              return null;
            const Icon = m === 'deliver' ? HandHeart : Users;
            return (
              <label
                key={m}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-4 text-sm font-semibold has-checked:border-emerald-600 has-checked:bg-emerald-50 has-checked:text-emerald-900"
              >
                <Icon size={21} />
                {m === 'deliver' ? 'กลุ่มเปราะบาง' : 'โอนต่อให้คนส่ง'}
                <input
                  type="radio"
                  name="destination"
                  checked={mode === m}
                  onChange={() => setChoice(m)}
                  className="ml-auto size-5 accent-emerald-700"
                />
              </label>
            );
          })}
          {mode === 'transfer' && (
            <label className="block text-sm font-semibold">
              ผู้รับช่วงต่อในพื้นที่
              <select
                className={input}
                value={target?.id ?? ''}
                onChange={(e) => setTargetId(e.target.value)}
              >
                <option value="">
                  {couriers.length ? 'เลือกผู้รับช่วงต่อ' : 'ไม่พบผู้รับช่วงต่อในพื้นที่'}
                </option>
                {couriers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} · {u.roleLabel} · {u.areaLabel}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {step === 3 &&
        (delivering ? (
          <div className={panel}>
            <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
              เลือกอาหารให้เหมาะกับสุขภาพของผู้รับ และงดเก็บข้อมูลส่วนบุคคลรายคน
            </p>
            <label className="block text-sm font-semibold">
              ชุมชน / หมู่บ้าน / ตำบล
              <select
                className={input}
                value={community?.id ?? ''}
                onChange={(e) => setCommunityId(e.target.value)}
              >
                <option value="">เลือกชุมชนที่ส่งมอบ</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullLabel}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <CountField label="จำนวนคน" value={people} onChange={setPeople} />
              <CountField label="จำนวนครัวเรือน" value={households} onChange={setHouseholds} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              รูปหลักฐานการส่งมอบ
              <PhotoUpload purpose="delivery" value={photoUrl} onChange={setPhotoUrl} onBusy={setUploading} />
            </div>
          </div>
        ) : (
          <div className={panel}>
            {recipient}
            <ItemList lines={lines} />
          </div>
        ))}
      {review !== null && (
        <SummaryDialog
          busy={submitting}
          loadingText={delivering ? 'กำลังส่งมอบ…' : 'กำลังโอนสต็อก…'}
          error={error || (hint || signature !== review ? 'ข้อมูลเปลี่ยน กรุณากลับไปตรวจสอบอีกครั้ง' : '')}
          onClose={() => setReview(null)}
          onConfirm={confirm}
        >
          {recipient}
          <ItemList lines={lines} />
          {totals}
        </SummaryDialog>
      )}
    </FieldFlow>
  );
}
