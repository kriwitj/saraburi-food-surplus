'use client';
import { ActionButton } from '@/components/ActionButton';
import { ProductImageField } from '@/components/ProductImage';

import React, { useState } from 'react';
import { Info, PlusCircle, X } from 'lucide-react';
import { CATEGORIES, type CategoryCode, type ProductMaster } from '@/lib/types';
import { useApp } from './AppContext';

interface NewProductModalProps {
  open: boolean;
  initialBarcode?: string;
  onClose: () => void;
  onCreated?: (product: ProductMaster) => void;
}

export function NewProductModal({ open, initialBarcode, onClose, onCreated }: NewProductModalProps) {
  const { createNewProduct } = useApp();
  const [barcode, setBarcode] = useState(() => initialBarcode || '');
  const [name, setName] = useState('');
  const [categoryCode, setCategoryCode] = useState<CategoryCode>('bakery');
  const [weight, setWeight] = useState('');
  const [imageId, setImageId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const w = parseInt(weight, 10);
    if (saving || uploading || !barcode.trim() || !name.trim() || !w || w <= 0) return;

    setSaving(true);
    setError('');
    try {
      const created = await createNewProduct({
        barcode: barcode.trim(),
        name: name.trim(),
        categoryCode,
        weightGrams: w,
        imageId,
      });
      if (!created) throw new Error('บันทึกสินค้าไม่สำเร็จ กรุณาตรวจข้อมูลและลองอีกครั้ง');
      setName('');
      setWeight('');
      onClose();
      onCreated?.(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-product-title"
        className="bg-white w-full max-w-lg max-h-full overflow-y-auto rounded-2xl shadow-2xl"
      >
        <div className="bg-[#F58220] text-white px-4 py-3 flex items-center justify-between">
          <h3 id="new-product-title" className="font-bold text-base flex items-center gap-2">
            <PlusCircle className="w-5 h-5" /> เพิ่มสินค้าใหม่เข้าฐานข้อมูล
          </h3>
          <button
            type="button"
            aria-label="ปิดหน้าต่างสินค้าใหม่"
            disabled={saving || uploading}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <p className="text-xs text-slate-600 bg-orange-50 p-2.5 rounded-xl border border-orange-100 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
            <span>
              บันทึกข้อมูลสินค้า 7-Eleven เพียงครั้งแรกครั้งเดียว
              ครั้งต่อไปสแกนบาร์โค้ดแล้วระบบจะคำนวณน้ำหนักให้อัตโนมัติ
            </span>
          </p>

          <div>
            <label htmlFor="new-product-barcode" className="block text-xs font-semibold text-slate-700 mb-1">
              รหัสบาร์โค้ด (Barcode)
            </label>
            <input
              type="text"
              id="new-product-barcode"
              minLength={4}
              maxLength={64}
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600 bg-slate-50"
              placeholder="เช่น 8850123456789"
            />
          </div>

          <div>
            <label htmlFor="new-product-name" className="block text-xs font-semibold text-slate-700 mb-1">
              ชื่อสินค้า
            </label>
            <input
              type="text"
              id="new-product-name"
              maxLength={200}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
              placeholder="เช่น ขนมปังไส้กรอก / นมถั่วเหลือง"
            />
          </div>

          <div>
            <label htmlFor="new-product-category" className="block text-xs font-semibold text-slate-700 mb-1">
              หมวดหมู่ผลิตภัณฑ์ (7 ประเภทตามโครงการ)
            </label>
            <select
              id="new-product-category"
              value={categoryCode}
              onChange={(e) => setCategoryCode(e.target.value as CategoryCode)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600 bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.id}. {c.name} (กรัม)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="new-product-weight" className="block text-xs font-semibold text-slate-700 mb-1">
              น้ำหนักสุทธิต่อชิ้น (กรัม)
            </label>
            <input
              type="number"
              id="new-product-weight"
              min={1}
              max={50000}
              required
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
              placeholder="ระบุตัวเลข เช่น 120"
            />
          </div>

          <ProductImageField value={imageId} onChange={setImageId} onBusy={setUploading} />
          {error && (
            <p role="alert" className="text-xs text-rose-700">
              {error}
            </p>
          )}
          <div className="pt-2 flex gap-2">
            <button
              type="button"
              disabled={saving || uploading}
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-semibold text-sm"
            >
              ยกเลิก
            </button>
            <ActionButton
              isLoading={saving || uploading}
              loadingText={uploading ? 'กำลังอัปโหลดรูป…' : 'กำลังบันทึก…'}
              type="submit"
              disabled={saving || uploading}
              className="flex-1 py-2.5 rounded-xl bg-[#008060] text-white font-semibold text-sm shadow-md hover:bg-emerald-700 disabled:opacity-50"
            >
              บันทึก &amp; เพิ่มลงตะกร้า
            </ActionButton>
          </div>
        </form>
      </div>
    </div>
  );
}
