'use client';
import { ActionButton } from '@/components/ActionButton';
import { NoticeDialog } from '@/components/NoticeDialog';
import { DeclarationPicker } from '@/components/DeclarationPicker';
import { clientId } from '@/lib/client-id.mjs';

import { ProductImage } from '@/components/ProductImage';
import { QualityModal, type QualityChecks } from '@/components/QualityModal';
import { FieldFlow } from '@/components/FieldFlow';
import Image from 'next/image';
import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, ImageIcon, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useApp, playBeepSound } from '@/components/AppContext';
import { BranchSelector } from '@/components/BranchSelector';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { PhotoUpload } from '@/components/PhotoUpload';
import { NewProductModal } from '@/components/NewProductModal';
import { getCategoryByCode, type ProductMaster } from '@/lib/types';

interface CartEntry {
  product: ProductMaster;
  qty: number;
  weightOverrideGrams?: number;
}

export default function ReceivePage() {
  const router = useRouter();
  const { data, showToast, submitWithQueue, refresh } = useApp();

  const branches = data?.branches ?? [];
  const products = data?.products ?? [];

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [clearOpen, setClearOpen] = useState(false);
  const [declarationId, setDeclarationId] = useState('');
  const [qualityOpen, setQualityOpen] = useState(false);
  const [qualityError, setQualityError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [newBarcode, setNewBarcode] = useState('');
  const requestKey = useRef<string | null>(null);
  const [note, setNote] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [showNewModal, setShowNewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [step, setStep] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const activeBranchId = selectedBranchId;
  const currentBranch = branches.find((b) => b.id === activeBranchId);
  const pending = currentBranch?.pending ?? [];
  const selectedDeclaration =
    pending.find((d) => d.id === declarationId) ?? pending[0] ?? currentBranch?.ready;
  const branch = currentBranch && { ...currentBranch, ready: selectedDeclaration };
  // Keep the reviewed declaration stable even when a queued request refreshes the provider.
  const [review, setReview] = useState<typeof branch>();
  const ready = review?.ready;
  const itemized = ready?.mode === 'ITEMIZED';
  const [refreshing, startRefresh] = React.useTransition();
  const [importing, startImport] = React.useTransition();
  const needsRefresh = useRef(!!data);
  useEffect(() => {
    // A direct visit already has a bootstrap request in progress.
    if (needsRefresh.current) startRefresh(refresh);
  }, [refresh]);
  useEffect(() => {
    top.current?.closest('.mobile-scroll')?.scrollTo(0, 0);
  }, [step]);
  function reset(id: string, noticeId = '') {
    setDeclarationId(noticeId);
    setQualityOpen(false);
    setQualityError('');
    setReview(undefined);
    setSelectedBranchId(id);
    setCart([]);

    setPhotoUrl('');
    setNote('');
    setStep(1);
    requestKey.current = null;
  }
  function importItems() {
    if (!ready) return;
    const items: CartEntry[] = [];
    for (const line of ready.items) {
      const product = products.find((p) => p.id === line.productId);
      if (!product) {
        showToast('ข้อมูลสินค้าเปลี่ยน กรุณาโหลดหน้าใหม่', 'warning');
        return;
      }
      items.push({ product, qty: line.quantityPcs });
    }
    setCart((prev) => [
      ...items,
      ...prev.filter((c) => !ready.items.some((line) => line.productId === c.product.id)),
    ]);
  }
  const declaredQty = (id: string) =>
    itemized ? ready.items.find((line) => line.productId === id)?.quantityPcs : undefined;
  const returned = itemized
    ? ready.items.reduce(
        (sum, i) => sum + i.quantityPcs - (cart.find((c) => c.product.id === i.productId)?.qty ?? 0),
        0,
      )
    : 0;
  const extra = itemized ? cart.reduce((sum, c) => sum + (declaredQty(c.product.id) ? 0 : c.qty), 0) : 0;

  const totalPieces = cart.reduce((sum, c) => sum + c.qty, 0);
  const totalGrams = cart.reduce(
    (sum, c) => sum + (c.weightOverrideGrams ?? c.product.weightGrams) * c.qty,
    0,
  );

  function addProductToCart(prod: ProductMaster) {
    const limit = declaredQty(prod.id);
    if (limit && (cart.find((c) => c.product.id === prod.id)?.qty ?? 0) >= limit) {
      showToast('ครบจำนวนที่ร้านแจ้งแล้ว', 'warning');
      return;
    }
    playBeepSound();
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [{ product: prod, qty: 1 }, ...prev];
    });
    showToast(`สแกนสำเร็จ: ${prod.name} (+${prod.weightGrams}g)`, 'success');
  }

  function handleBarcode(barcode: string) {
    const product = products.find((p) => p.barcode === barcode || p.aliases?.includes(barcode));
    if (product) addProductToCart(product);
    else {
      setNewBarcode(barcode);
      setShowNewModal(true);
    }
  }

  function updateQty(index: number, delta: number) {
    setCart((prev) => {
      const next = [...prev];
      const updated = next[index].qty + delta;
      if (updated <= 0) {
        next.splice(index, 1);
      } else {
        next[index] = { ...next[index], qty: updated };
      }
      return next;
    });
  }

  function updateWeightOverride(index: number, grams: number) {
    setCart((prev) => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        weightOverrideGrams: grams > 0 ? grams : undefined,
      };
      return next;
    });
  }

  async function handleConfirm(quality: QualityChecks) {
    if (submitting) return;
    const { checkPackaging, checkExpiry, checkStorage, qualityAcknowledged } = quality;
    const allSafetyPassed = checkPackaging && checkExpiry && checkStorage;
    setQualityError('');
    if (!activeBranchId) {
      showToast('กรุณาเลือกสาขา 7-Eleven', 'warning');
      return;
    }
    if (cart.length === 0) {
      showToast('กรุณาสแกนสินค้าอย่างน้อย 1 รายการ', 'warning');
      return;
    }

    if (!photoUrl || uploading) {
      showToast('กรุณาอัปโหลดรูปหลักฐานก่อนบันทึก', 'warning');
      return;
    }
    setSubmitting(true);
    requestKey.current ??= clientId();
    const res = await submitWithQueue(
      '/api/pickups',
      {
        branchId: activeBranchId,
        declarationId: ready?.id,
        declarationRevision: ready?.revision,
        checkPackaging,
        checkExpiry,
        checkStorage,
        qualityAcknowledged,
        photoUrl: photoUrl || undefined,
        note: note.trim() || undefined,
        idempotencyKey: requestKey.current,
        items: cart.map((c) => ({
          productId: c.product.id,
          quantityPcs: c.qty,
          supplemental: itemized && !declaredQty(c.product.id),
          weightOverrideGrams: c.weightOverrideGrams,
        })),
      },
      'รับสินค้าเข้าสต็อก',
    );
    setSubmitting(false);

    if (!res.ok) {
      setQualityError(res.error || 'บันทึกไม่สำเร็จ');
      return;
    }

    if (res.queued) {
      showToast('บันทึกลงคิวแล้ว รอเชื่อมต่อเพื่อยืนยันกับระบบ', 'warning');
      reset('');
      router.push('/field');
      return;
    }
    if (!allSafetyPassed) {
      showToast('บันทึกส่งคืนร้าน 7-Eleven (ไม่ผ่าน Food Safety) เรียบร้อย', 'warning');
    } else {
      showToast(`รับเข้าสต็อกส่วนตัวสำเร็จ +${totalPieces} ชิ้น!`, 'success');
    }
    reset('');
    router.push('/field');
  }

  const busy = uploading || submitting || refreshing || importing;
  const hint = !branch
    ? 'กรุณาเลือกสาขา'
    : step === 1
      ? undefined
      : !cart.length
        ? 'เพิ่มสินค้าอย่างน้อย 1 รายการ'
        : cart.some((c) => (c.weightOverrideGrams ?? 0) > 50000)
          ? 'น้ำหนักต่อชิ้นต้องไม่เกิน 50,000 กรัม'
          : step === 3 && !photoUrl
            ? 'กรุณาแนบรูปหลักฐานการรับสินค้า'
            : undefined;
  function next() {
    if (step === 3) {
      setQualityError('');
      setQualityOpen(true);
      return;
    }
    if (step === 1) {
      if (
        review &&
        (review.ready?.id !== branch?.ready?.id || review.ready?.revision !== branch?.ready?.revision)
      )
        reset(activeBranchId, selectedDeclaration?.id);
      setReview(branch);
    }
    setStep(step + 1);
  }
  const steps = ['เลือกสาขา', 'เช็คสินค้า', 'สรุปข้อมูล'] as const;
  const label = step < 3 ? 'ถัดไป' : 'ยืนยันเข้ารับ';
  return (
    <FieldFlow
      title={steps[step - 1]}
      step={step}
      steps={steps}
      onBack={
        step === 1
          ? () => {
              reset('');
              router.replace('/field');
            }
          : () => setStep(step - 1)
      }
      busy={busy}
      action={{
        loadingText: uploading
          ? 'กำลังอัปโหลดรูป…'
          : refreshing
            ? 'กำลังโหลดข้อมูลร้าน…'
            : importing
              ? 'กำลังดึงสินค้า…'
              : 'กำลังบันทึก…',
        label,
        onAction: next,
        disabled: !!hint || showNewModal,
        hint,
      }}
    >
      {clearOpen && (
        <NoticeDialog
          title="ล้างสินค้าทั้งหมดหรือไม่"
          onClose={() => setClearOpen(false)}
          actions={
            <>
              <button
                type="button"
                className="rounded-xl border px-4 py-2"
                onClick={() => setClearOpen(false)}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                className="rounded-xl bg-rose-700 px-4 py-2 text-white"
                onClick={() => {
                  setCart([]);
                  setClearOpen(false);
                }}
              >
                ยืนยันล้างสินค้า
              </button>
            </>
          }
        >
          สินค้าที่เลือก {cart.length} รายการจะถูกนำออกจากตะกร้า
        </NoticeDialog>
      )}
      <div ref={top} className="space-y-4">
        {step === 1 && (
          <section className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200 space-y-3">
            <ActionButton
              isLoading={refreshing}
              loadingText="กำลังโหลดข้อมูลร้าน…"
              className="min-h-9 text-xs font-semibold text-emerald-800 underline"
              onClick={() => startRefresh(refresh)}
            >
              โหลดสถานะสาขาล่าสุด
            </ActionButton>
            <BranchSelector branches={branches} value={selectedBranchId} onChange={(id) => reset(id)} />
            {currentBranch && (
              <DeclarationPicker
                pending={pending}
                value={selectedDeclaration?.id ?? ''}
                onChange={(id) => reset(activeBranchId, id)}
              />
            )}
          </section>
        )}
        {step > 1 && (
          <section className="bg-white rounded-2xl p-4 border border-slate-200 space-y-2 text-sm">
            <h3 className="font-bold">{branch?.displayName}</h3>
            <p className="text-xs text-slate-600">
              โทรสาขา {branch?.branchPhone || '—'} · ผู้ติดต่อ {ready?.contact || '—'} {ready?.phone}
            </p>
            {step === 2 && ready && (
              <>
                <p className="font-semibold text-emerald-800">ร้านแจ้งยอดไว้ {ready.total} ชิ้น</p>
                <Image
                  src={ready.photoUrl}
                  alt="รูปกองสินค้าจากร้าน"
                  unoptimized
                  width={360}
                  height={220}
                  className="w-full h-36 rounded-xl object-contain bg-slate-50"
                />
                {itemized ? (
                  <>
                    {ready.items.map((i) => (
                      <div key={i.productId} className="flex items-center justify-between gap-2 text-xs">
                        <ProductImage
                          imageId={products.find((p) => p.id === i.productId)?.imageId}
                          name={products.find((p) => p.id === i.productId)?.name ?? ''}
                        />
                        <span className="flex-1">{products.find((p) => p.id === i.productId)?.name}</span>
                        <b className="shrink-0">{i.quantityPcs} ชิ้น</b>
                      </div>
                    ))}
                    <ActionButton
                      isLoading={importing}
                      loadingText="กำลังดึงสินค้า…"
                      onClick={() => startImport(importItems)}
                      className="w-full bg-emerald-700 text-white p-3 rounded-xl disabled:opacity-40"
                    >
                      {cart.length ? 'คืนจำนวนตามที่ร้านแจ้ง' : 'ดึงลงตะกร้า'}
                    </ActionButton>
                    <p className="text-xs text-slate-600">
                      ลดจำนวนหรือลบสินค้าที่ไม่ผ่านเกณฑ์ ส่วนต่างจะบันทึกเป็นสินค้าส่งคืน
                    </p>
                  </>
                ) : (
                  <p className="text-xs">ร้านแจ้งเฉพาะยอดรวม กรุณาสแกนสินค้าจริงเพื่อคำนวณน้ำหนัก</p>
                )}
              </>
            )}
            {step === 3 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                {cart.map((c) => (
                  <div key={c.product.id} className="flex justify-between gap-2 text-xs">
                    <ProductImage imageId={c.product.imageId} name={c.product.name} />
                    <span className="flex-1">{c.product.name}</span>
                    <b className="shrink-0">{c.qty} ชิ้น</b>
                  </div>
                ))}
                <p className="font-bold">
                  {cart.length} รายการ · {totalPieces} ชิ้น · {totalGrams.toLocaleString('th-TH')} กรัม
                </p>
                {returned > 0 && <p className="text-amber-800">ส่งคืน {returned} ชิ้น</p>}
                {extra > 0 && <p className="text-emerald-800">สแกนเพิ่มเติม {extra} ชิ้น</p>}
                {!itemized && ready && ready.total !== totalPieces ? (
                  <p className="text-amber-800">
                    ยอดต่างจากที่ร้านแจ้ง ({ready.total} ชิ้น) กรุณาตรวจสอบอีกครั้ง
                  </p>
                ) : null}
              </div>
            )}
          </section>
        )}
        {step === 2 && (
          <>
            <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <Camera className="w-4 h-4" /> กล้องสแกนบาร์โค้ดสินค้า
                </span>
                <span className="text-[10px] text-slate-400">คำนวณน้ำหนักอัตโนมัติ</span>
              </div>

              <BarcodeScanner onScan={handleBarcode} />
              <div className="grid grid-cols-1 gap-2">
                <div className="flex gap-2 mt-1">
                  <select
                    value=""
                    onChange={(e) => {
                      const p = products.find((item) => item.barcode === e.target.value);
                      if (p) addProductToCart(p);
                    }}
                    className="min-w-0 flex-1 px-2.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="">-- หรือเลือกสินค้าจากรายการ --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.barcode}>
                        {p.name} ({p.weightGrams}g)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setNewBarcode('');
                      setShowNewModal(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#F58220] hover:bg-orange-500 text-white text-xs font-semibold shrink-0 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> บาร์โค้ดใหม่
                  </button>
                </div>
              </div>
            </div>
            {/* Scanned Cart List */}
            <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-emerald-600" />
                  รายการที่เลือก ({totalPieces} ชิ้น | {totalGrams.toLocaleString('th-TH')} กรัม)
                </h3>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setClearOpen(true)}
                    className="text-[11px] text-rose-600 hover:underline"
                  >
                    ล้างสินค้าทั้งหมด
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="text-center py-5 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-400 text-xs">
                  {itemized ? 'กดดึงลงตะกร้าด้านบน' : 'ยังไม่มีรายการ เปิดกล้องสแกนหรือกรอกเลขบาร์โค้ดด้านบน'}
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map((c, idx) => {
                    const cat = getCategoryByCode(c.product.categoryCode);
                    const unitWeight = c.weightOverrideGrams ?? c.product.weightGrams;
                    return (
                      <div
                        key={c.product.id}
                        className="relative pr-11 p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          aria-label={'ลบ ' + c.product.name}
                          className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-rose-700 hover:bg-rose-100"
                          onClick={() => updateQty(idx, -c.qty)}
                        >
                          <Trash2 size={17} />
                        </button>
                        <ProductImage imageId={c.product.imageId} name={c.product.name} />
                        <div className="min-w-36 flex-1">
                          <span className={`text-[10px] px-1.5 py-0.2 rounded border ${cat.colorClass}`}>
                            {cat.short}
                          </span>
                          <div className="font-semibold text-xs text-slate-800 truncate mt-0.5">
                            {c.product.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <input
                              type="number"
                              min={1}
                              max={50000}
                              value={unitWeight}
                              onChange={(e) => updateWeightOverride(idx, parseInt(e.target.value, 10))}
                              aria-label="น้ำหนักต่อชิ้น (กรัม)"
                              className="w-14 px-1.5 py-0.5 rounded border border-slate-300 bg-white text-center text-[11px] font-semibold"
                            />
                            <span>
                              g/ชิ้น • รวม <b>{(unitWeight * c.qty).toLocaleString('th-TH')}g</b>
                            </span>
                          </div>
                        </div>
                        <div className="ml-auto flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={c.qty <= 1}
                            onClick={() => updateQty(idx, -1)}
                            className="disabled:opacity-40 w-7 h-7 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold flex items-center justify-center"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-bold text-xs">{c.qty}</span>
                          <button
                            type="button"
                            disabled={itemized && c.qty >= (declaredQty(c.product.id) ?? Infinity)}
                            onClick={() => updateQty(idx, 1)}
                            className="disabled:opacity-30 w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
        {step === 3 && (
          <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200 space-y-3">
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#F58220]" /> หลักฐานภาพถ่ายการรับสินค้า (รูปรับ)
              </span>
              <PhotoUpload purpose="pickup" value={photoUrl} onChange={setPhotoUrl} onBusy={setUploading} />
            </div>

            <input
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="หมายเหตุเพิ่มเติม (ถ้ามี) เช่น สินค้าใกล้หมดอายุวันพรุ่งนี้"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-emerald-600"
            />
          </div>
        )}
        {qualityOpen && (
          <QualityModal
            count={cart.length}
            pieces={totalPieces}
            grams={totalGrams}
            busy={submitting}
            error={qualityError}
            onClose={() => setQualityOpen(false)}
            onConfirm={handleConfirm}
          />
        )}
        <NewProductModal
          key={`${newBarcode}-${showNewModal}`}
          initialBarcode={newBarcode}
          open={showNewModal}
          onClose={() => setShowNewModal(false)}
          onCreated={(prod) => addProductToCart(prod)}
        />
      </div>
    </FieldFlow>
  );
}
