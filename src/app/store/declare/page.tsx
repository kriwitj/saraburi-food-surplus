'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ActionButton } from '@/components/ActionButton';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { FieldFlow } from '@/components/FieldFlow';
import { NewProductModal } from '@/components/NewProductModal';
import { NoticeDialog } from '@/components/NoticeDialog';
import { PhotoUpload } from '@/components/PhotoUpload';
import { StoreProductCard } from '@/components/StoreProductCard';
import { useApp, playBeepSound, type Shop } from '@/components/AppContext';
import { card, input, primary, useStoreSave } from '@/components/StoreShell';
import type { ProductMaster } from '@/lib/types';

const steps = ['เลือกผู้ติดต่อ', 'ระบุรายการอาหาร', 'รูปและยืนยัน'] as const;
const limit = 100000;
const secondary = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium disabled:opacity-40';

type Entry = Shop['history'][number];
type Step = 1 | 2 | 3;

export default function Declare() {
  const router = useRouter();
  const editId = useSearchParams().get('edit');
  const { data } = useApp();
  const entry = data?.shop?.history.find((item) => item.id === editId);
  if (editId && entry?.status !== 'READY_FOR_PICKUP') {
    return (
      <FieldFlow title="ใบแจ้งอาหาร" onBack={() => router.replace('/store')}>
        <section className={card}>
          <p>รายการไม่พร้อมแก้ไขหรือถูกนำไปดำเนินการแล้ว</p>
          <Link href="/store" className={primary}>
            กลับหน้าร้าน
          </Link>
        </section>
      </FieldFlow>
    );
  }
  return <DeclareForm key={editId ?? 'new'} entry={entry} />;
}

function DeclareForm({ entry }: { entry?: Entry }) {
  const { data, refresh, isOnline } = useApp();
  const shop = data!.shop!;
  const contacts = shop.staff.filter((person) => person.is_active);
  const { save, error, busy } = useStoreSave();
  const router = useRouter();

  const [step, setStep] = useState<Step>(entry ? 2 : 1);
  const [staffId, setStaffId] = useState(entry?.staff_id ?? contacts[0]?.id ?? '');
  const [summary, setSummary] = useState(entry?.mode === 'SUMMARY');
  const [revision] = useState(entry?.revision);
  const [count, setCount] = useState(entry?.mode === 'SUMMARY' ? String(entry.total_pcs) : '');
  const [cart, setCart] = useState<{ product: ProductMaster; qty: number }[]>(
    () =>
      entry?.items.flatMap((line) => {
        const product = data!.products.find((p) => p.id === line.productId);
        return product ? [{ product, qty: line.quantityPcs }] : [];
      }) ?? [],
  );
  const [missingProducts] = useState(!!entry && entry.items.length !== cart.length);
  const [photo, setPhoto] = useState('');
  const [note, setNote] = useState(entry?.note ?? '');
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [barcode, setBarcode] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'clear' | 'confirm' | null>(null);
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [finished, setFinished] = useState(false);
  const pending = useRef(false);

  const missingSetup = !entry && (!shop.branch_phone?.trim() || contacts.length === 0);
  const contact = entry
    ? shop.staff.find((person) => person.id === entry.staff_id)
    : contacts.find((person) => person.id === staffId);
  const contactName = entry?.staff_name ?? contact?.staff_name;
  const evidence = photo || entry?.photo_url || '';
  const total = summary ? Number(count) : cart.reduce((sum, line) => sum + line.qty, 0);
  const validTotal = Number.isInteger(total) && total >= 1 && total <= limit;
  const validItems =
    validTotal &&
    (summary ||
      (cart.length > 0 &&
        cart.length <= 500 &&
        cart.every((line) => Number.isInteger(line.qty) && line.qty >= 1)));

  const contactHint = missingSetup
    ? 'กรุณากรอกข้อมูลร้านให้ครบ'
    : !contactName
      ? 'เลือกผู้ติดต่อวันนี้'
      : undefined;
  const itemHint = missingProducts
    ? 'ข้อมูลสินค้าเปลี่ยน กรุณาโหลดหน้าใหม่'
    : !validItems
      ? 'ระบุจำนวนเต็มอย่างน้อย 1 ชิ้น รวมไม่เกิน 100,000 ชิ้น และไม่เกิน 500 รายการ'
      : undefined;
  const submitHint =
    contactHint ||
    itemHint ||
    (!isOnline ? 'เชื่อมต่ออินเทอร์เน็ตก่อนส่งข้อมูล' : !evidence ? 'แนบรูปกองสินค้าก่อนยืนยัน' : undefined);
  const hint = step === 1 ? contactHint : step === 2 ? itemHint || contactHint : submitHint;
  const working = busy || uploading || finished;
  const searchTerm = search.trim().toLowerCase();
  const matches = searchTerm
    ? data!.products.filter((product) => product.name.toLowerCase().includes(searchTerm)).slice(0, 8)
    : [];

  function goBack() {
    if (step === 1) router.replace('/store');
    else setStep(step === 3 ? 2 : 1);
  }

  function advance() {
    if (hint || working || barcode !== null) return;
    if (step === 3) setDialog('confirm');
    else setStep(step === 1 ? 2 : 3);
  }

  function add(product: ProductMaster) {
    setSearch('');
    playBeepSound();
    setCart((items) =>
      items.some((line) => line.product.id === product.id)
        ? items.map((line) =>
            line.product.id === product.id ? { product, qty: Math.min(limit, line.qty + 1) } : line,
          )
        : [...items, { product, qty: 1 }],
    );
  }

  async function confirm() {
    if (pending.current || working || dialog !== 'confirm' || submitHint) return;
    pending.current = true;
    const detail = summary
      ? { mode: 'SUMMARY', total }
      : {
          mode: 'ITEMIZED',
          items: cart.map((line) => ({ productId: line.product.id, quantityPcs: line.qty })),
        };
    const payload = entry
      ? { action: 'edit', id: entry.id, revision, photoUrl: photo || undefined, note, ...detail }
      : { action: 'declare', staffId, photoUrl: photo, note, ...detail };
    try {
      if (await save(payload)) {
        setFinished(true);
        router.replace('/store');
      } else if (!entry) {
        await refresh();
      }
    } finally {
      pending.current = false;
    }
  }

  return (
    <FieldFlow
      title={steps[step - 1]}
      step={step}
      steps={steps}
      onBack={goBack}
      busy={working}
      offlineMessage="ออฟไลน์ · เชื่อมต่ออินเทอร์เน็ตก่อนอัปโหลดรูปและส่งข้อมูล"
      action={{
        label: step < 3 ? 'ถัดไป' : entry ? 'บันทึกการแก้ไข' : 'ยืนยันแจ้งอาหาร',
        loadingText: uploading ? 'กำลังอัปโหลดรูป…' : 'กำลังบันทึก…',
        disabled: !!hint || barcode !== null || dialog !== null,
        hint,
        onAction: advance,
      }}
    >
      {step === 1 && (
        <section className={card}>
          <div>
            <p className="text-xs font-semibold text-emerald-700">7-Eleven · รหัส {shop.branch_code}</p>
            <h2 className="mt-1 text-base font-bold">{shop.branch_name}</h2>
            <p className="mt-1 text-sm text-slate-600">เบอร์หลักสาขา · {shop.branch_phone || 'ยังไม่ระบุ'}</p>
          </div>
          {entry ? (
            <p>
              ผู้ติดต่อในใบแจ้ง · <strong>{contactName}</strong>
            </p>
          ) : (
            <label className="block font-medium">
              ผู้ติดต่อวันนี้
              <select
                aria-label="ผู้ติดต่อวันนี้"
                className={input}
                value={contact?.id ?? ''}
                onChange={(e) => setStaffId(e.target.value)}
              >
                <option value="">เลือกผู้ติดต่อ</option>
                {contacts.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.staff_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {contact && <p className="text-emerald-800">โทร {contact.staff_phone}</p>}
          {missingSetup && (
            <Link href="/store/profile" className={primary}>
              ไปหน้าจัดการร้าน
            </Link>
          )}
        </section>
      )}

      {step === 2 && (
        <section className={card}>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
            role="group"
            aria-label="โหมดการแจ้งอาหาร"
          >
            {['แยกสินค้า', 'จำนวนรวม'].map((label, i) => (
              <button
                type="button"
                key={label}
                className="min-h-11 rounded-lg px-2 font-semibold aria-pressed:bg-white aria-pressed:text-emerald-800 aria-pressed:shadow-xs"
                aria-pressed={summary === Boolean(i)}
                onClick={() => setSummary(Boolean(i))}
              >
                {label}
              </button>
            ))}
          </div>
          {summary ? (
            <div className="space-y-2">
              <label htmlFor="store-total" className="font-medium">
                จำนวนชิ้นทั้งหมด
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={secondary}
                  aria-label="ลดจำนวนรวม"
                  disabled={Number(count) <= 1}
                  onClick={() => setCount(String(Math.max(1, Math.floor(Number(count)) - 1)))}
                >
                  −
                </button>
                <input
                  id="store-total"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={limit}
                  step={1}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 p-2.5 text-center"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
                <button
                  type="button"
                  className={secondary}
                  aria-label="เพิ่มจำนวนรวม"
                  disabled={Number(count) >= limit}
                  onClick={() => setCount(String(Math.max(1, Math.floor(Number(count)) + 1)))}
                >
                  +
                </button>
              </div>
            </div>
          ) : (
            <>
              <BarcodeScanner
                onScan={(code) => {
                  const product = data!.products.find((p) => p.barcode === code || p.aliases?.includes(code));
                  if (product) add(product);
                  else setBarcode(code);
                }}
              />
              <label className="block font-medium">
                ค้นหาตามชื่อสินค้า
                <input
                  type="search"
                  className={input}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={100}
                />
              </label>
              {searchTerm &&
                (matches.length ? (
                  <ul
                    aria-label="ผลค้นหาสินค้า"
                    className="divide-y divide-slate-100 rounded-xl border border-slate-200"
                  >
                    {matches.map((product) => (
                      <li key={product.id}>
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center justify-between gap-2 p-2.5 text-left hover:bg-emerald-50"
                          onClick={() => add(product)}
                        >
                          <span>{product.name}</span>
                          <span className="text-xs text-emerald-800">เพิ่ม</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p role="status" className="text-xs text-slate-600">
                    ไม่พบสินค้าตามชื่อที่ค้นหา
                  </p>
                ))}
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <h2 className="font-semibold">
                  {cart.length} รายการ · {total.toLocaleString('th-TH')} ชิ้น
                </h2>
                {!!cart.length && (
                  <button
                    type="button"
                    className="min-h-10 text-xs font-semibold text-rose-700 underline"
                    onClick={() => setDialog('clear')}
                  >
                    ล้างสินค้าทั้งหมด
                  </button>
                )}
              </div>
              {cart.map(({ product, qty }) => (
                <StoreProductCard
                  key={product.id}
                  product={product}
                  quantity={qty}
                  onChange={(quantity) =>
                    setCart((items) =>
                      items.map((line) =>
                        line.product.id === product.id ? { ...line, qty: quantity } : line,
                      ),
                    )
                  }
                  onRemove={() => setCart((items) => items.filter((line) => line.product.id !== product.id))}
                />
              ))}
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <>
          <section className={card}>
            <h2 className="text-base font-bold">สรุปใบแจ้งอาหาร</h2>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-slate-600">สาขา</dt>
                <dd className="font-medium">
                  {shop.branch_code} · {shop.branch_name}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">ผู้ติดต่อ</dt>
                <dd className="font-medium">
                  {contactName}
                  {contact?.staff_phone ? ' · ' + contact.staff_phone : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">โหมด</dt>
                <dd className="font-medium">{summary ? 'จำนวนรวม' : 'แยกสินค้า'}</dd>
              </div>
            </dl>
            {!summary && (
              <ul className="divide-y divide-slate-100">
                {cart.map((line) => (
                  <li key={line.product.id} className="flex justify-between gap-3 py-2">
                    <span>{line.product.name}</span>
                    <b className="shrink-0">{line.qty.toLocaleString('th-TH')} ชิ้น</b>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-slate-100 pt-3 text-base font-bold text-emerald-800">
              รวม {total.toLocaleString('th-TH')} ชิ้น
            </p>
          </section>
          <section className={card}>
            <h2 className="font-semibold">รูปกองสินค้าทั้งหมด</h2>
            {entry && !photo && (
              <p className="text-xs text-slate-600">ใช้รูปเดิมของใบแจ้ง หรือเลือกรูปใหม่ได้</p>
            )}
            <PhotoUpload purpose="declaration" value={evidence} onChange={setPhoto} onBusy={setUploading} />
            <label className="block font-medium">
              หมายเหตุเพิ่มเติม (ถ้ามี)
              <textarea
                className={input}
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </section>
        </>
      )}

      {missingSetup && !setupDismissed && (
        <NoticeDialog
          title="ข้อมูลร้านยังไม่ครบ"
          onClose={() => setSetupDismissed(true)}
          actions={
            <>
              <button type="button" className={secondary} onClick={() => setSetupDismissed(true)}>
                ปิด
              </button>
              <Link href="/store/profile" className={primary}>
                ไปหน้าจัดการร้าน
              </Link>
            </>
          }
        >
          {!shop.branch_phone?.trim() && <p>เพิ่มเบอร์โทรศัพท์สาขา</p>}
          {!contacts.length && <p>เพิ่มหรือเปิดใช้งานผู้ติดต่ออย่างน้อย 1 คน</p>}
        </NoticeDialog>
      )}

      {dialog === 'clear' && (
        <NoticeDialog
          title="ล้างสินค้าทั้งหมดหรือไม่"
          onClose={() => setDialog(null)}
          actions={
            <>
              <button type="button" className={secondary} onClick={() => setDialog(null)}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="rounded-xl bg-rose-700 px-3 py-2 text-white"
                onClick={() => {
                  setCart([]);
                  setDialog(null);
                }}
              >
                ยืนยันล้างสินค้า
              </button>
            </>
          }
        >
          สินค้า {cart.length} รายการจะถูกนำออกจากตะกร้า
        </NoticeDialog>
      )}

      {dialog === 'confirm' && (
        <NoticeDialog
          title={entry ? 'ยืนยันการแก้ไขใบแจ้ง' : 'ตรวจสอบก่อนแจ้งอาหาร'}
          onClose={() => {
            if (!working && !pending.current) setDialog(null);
          }}
          actions={
            <>
              <button type="button" className={secondary} disabled={working} onClick={() => setDialog(null)}>
                กลับไปแก้ไข
              </button>
              <ActionButton
                className="rounded-xl bg-emerald-700 px-3 py-2 font-semibold text-white"
                isLoading={working}
                loadingText="กำลังบันทึก…"
                disabled={!!submitHint}
                onClick={confirm}
              >
                ยืนยันส่งข้อมูล
              </ActionButton>
            </>
          }
        >
          <p>
            อาหารส่วนเกิน <strong>{total.toLocaleString('th-TH')} ชิ้น</strong>
          </p>
          <p className="mt-2">
            ผู้ติดต่อ · <strong>{contactName ?? '—'}</strong>
          </p>
          {error && (
            <p role="alert" className="mt-3 text-rose-700">
              {error}
            </p>
          )}
        </NoticeDialog>
      )}

      {barcode !== null && (
        <NewProductModal initialBarcode={barcode} open onCreated={add} onClose={() => setBarcode(null)} />
      )}
    </FieldFlow>
  );
}
